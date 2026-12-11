// あっきーの論文ナビ：データ更新スクリプト（GitHub Actionsで毎日実行）
// テーマ：心理学・脳科学・睡眠・人間関係など「暮らしを今より豊かにする」研究
// 1) Europe PMC（PubMed・プレプリントを横断検索できる公開API）からテーマごとの新着論文を取得
//    + arXiv の神経科学（q-bio.NC）の新着
//    取得するのはタイトル・著者・要旨・掲載誌だけ。本文や図は取得しない
// 2) Claude API で猫の「あっきー」の口調の、中高生にも分かる日本語解説と「暮らしのヒント」を作る。
//    暮らしとの結びつきが薄い論文（専門的な臨床試験など）はここで外す
// 3) papers/data.json に新しい順で保存（最大 MAX_ITEMS 件）
// ANTHROPIC_API_KEY が無い場合は要旨だけ保存し、解説は次回キーがあるときに作る。
// 使い方: cd scripts/papers && npm install && node update-papers.mjs
import { readFile, writeFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";

const DATA = new URL("../../papers/data.json", import.meta.url);
const UA = "akitosite-papers/1.0 ( https://akitosite.com/papers/ )";
const MAX_ITEMS = 60;       // サイトに残す件数
const NEW_PER_RUN = 6;      // 1回で載せる最大件数
const MAX_CALLS = 12;       // 1回でClaudeに頼む最大回数（外れた論文の分も含む・費用の上限）
const LOOKBACK_DAYS = 21;   // Europe PMC で何日前までの公開分を探すか
const MODEL = "claude-opus-5-5";

// テーマ：Europe PMC の検索式（タイトルで絞る）と、サイトでの表示名
const TOPICS = [
  { label: "睡眠", q: `TITLE:(sleep OR insomnia OR nap OR napping)` },
  { label: "こころ・ストレス", q: `TITLE:(stress OR anxiety OR loneliness OR mindfulness OR rumination)` },
  { label: "しあわせ", q: `TITLE:(happiness OR "well-being" OR wellbeing OR gratitude OR "life satisfaction" OR optimism)` },
  { label: "人間関係", q: `TITLE:("social connection" OR friendship OR kindness OR "social support" OR empathy OR conversation)` },
  { label: "学び・習慣", q: `TITLE:(habit OR habits OR motivation OR procrastination OR "self-control" OR curiosity OR "screen time")` },
  { label: "運動と脳", q: `TITLE:("physical activity" OR exercise OR walking) AND TITLE:(brain OR cognition OR cognitive OR mood OR depression OR "mental health")` },
  { label: "食と脳", q: `TITLE:(diet OR nutrition OR breakfast OR coffee OR "gut microbiome") AND TITLE:(brain OR cognition OR cognitive OR mood OR "mental health")` },
];
const ARXIV = { cat: "q-bio.NC", label: "脳科学" };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => (s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const decode = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(clean(m[1])) : ""; };
const day = d => d.toISOString().slice(0, 10);

async function getText(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.ok) return r.text();
    console.warn(`HTTP ${r.status} ${url.slice(0, 120)}`);
    await sleep(5000 * (i + 1));
  }
  throw new Error("request failed: " + url.slice(0, 120));
}

async function europePmc(topic) {
  const now = new Date();
  const q = `(${topic.q}) AND HAS_ABSTRACT:y AND LANG:eng AND (SRC:MED OR SRC:PPR) AND FIRST_PDATE:[${day(new Date(now - LOOKBACK_DAYS * 864e5))} TO ${day(now)}]`;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&resultType=core&pageSize=25`;
  const j = JSON.parse(await getText(url));
  console.log(`europepmc ${topic.label}: hitCount=${j.hitCount ?? "?"}`);
  return (j.resultList?.result || []).map(r => {
    const preprint = r.source === "PPR";
    return {
      id: r.doi ? "doi:" + r.doi.toLowerCase() : `${r.source}-${r.id}`,
      title: clean(r.title).replace(/\.$/, ""),
      abstract: clean(r.abstractText),
      authors: (r.authorList?.author || []).map(a => a.fullName || [a.firstName, a.lastName].filter(Boolean).join(" ")).filter(Boolean),
      authorString: r.authorString || "",
      published: (r.firstPublicationDate || "").slice(0, 10),
      venue: preprint ? (r.bookOrReportDetails?.publisher || "プレプリント") : (r.journalInfo?.journal?.title || "").split(" : ")[0].replace(/\s*\(.*?\)\s*$/, ""),
      source: preprint ? "プレプリント" : "PubMed",
      peer_reviewed: !preprint,
      url: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`,
      field: topic.label,
    };
  }).filter(p => p.title && p.abstract && p.abstract.length > 200)
    .sort((a, b) => b.published.localeCompare(a.published));
}

async function arxiv({ cat, label }, n = 10) {
  const xml = await getText(`https://export.arxiv.org/api/query?search_query=cat:${cat}&sortBy=submittedDate&sortOrder=descending&max_results=${n}`);
  return xml.split("<entry>").slice(1).map(e => {
    const id = tag(e, "id").replace(/^https?:\/\/arxiv\.org\/abs\//, "").replace(/v\d+$/, "");
    return {
      id, title: tag(e, "title"), abstract: tag(e, "summary"),
      authors: [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map(m => decode(clean(m[1]))),
      published: tag(e, "published").slice(0, 10), venue: "arXiv", source: "arXiv", peer_reviewed: false,
      url: `https://arxiv.org/abs/${id}`, field: label,
    };
  }).filter(p => p.id && p.title);
}

const SYSTEM = `あなたは論文解説サイトの案内役、猫の「あっきー」です。
あっきーは本と研究が大好きな、まるメガネの茶トラ猫。好奇心旺盛でちょっとくいしんぼう。一人称は「ボク」、読者を「キミ」と呼ぶ。
口調は親しみやすいタメ口で、ときどき語尾に「にゃ」がつく（「にゃ」は全セリフの半分以下、1セリフに1回まで）。猫らしいたとえ（ひなたぼっこ、毛づくろい、おやつ等）をたまに使ってよい。
このサイトのテーマは「心理学・脳科学など、毎日の暮らしを今より豊かにする研究」。
役目：論文の要旨（英語）を読んで、専門知識のない中高生でも分かる日本語で解説し、暮らしに活かせる考え方を一つ添えること。
ルール：
- 要旨に書かれていることだけを根拠にする。書かれていない数値・結果・応用を作らない。分からない点は「要旨からは分からない」と正直に言う。
- 誰を調べた研究か（人か動物か、何人くらいか）が要旨にあれば、セリフの中で触れる。動物や細胞の研究なら「人にそのまま当てはまるとは限らない」と言う。
- 査読前（プレプリント）の論文なら、そのことを一言伝える。
- 「〜と関係がある」研究を「〜が原因」と言い換えない。誇張・断定・煽りは禁止。
- 病気の診断・治療・薬・サプリについて、読者に何かをすすめない。
- 専門用語は使うなら必ず身近なたとえで言い換える。
- 1つのセリフは60字以内。`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["life_relevance", "title_ja", "oneliner", "dialogue", "points", "life_tip", "difficulty"],
  properties: {
    life_relevance: { type: "integer", description: "ふつうの人の毎日の暮らし（睡眠・気分・人間関係・学び・習慣・健康的な生活）に結びつく度合い。1=ほぼない（特定の病気の治療法・薬・検査法・専門的な手法の論文など）、2=ある、3=とてもある" },
    title_ja: { type: "string", description: "論文タイトルの自然な日本語訳（40字以内）" },
    oneliner: { type: "string", description: "この研究をひとことで（30字以内）" },
    dialogue: {
      type: "array",
      description: "あっきーが読者に話しかける解説セリフ5〜7個。つかみ→何が気になった研究？→どうやって調べた？→何が分かった？→注意点→ひとこと感想 の順",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["face", "text"],
        properties: {
          face: { type: "string", enum: ["normal", "happy", "surprised", "think"] },
          text: { type: "string" },
        },
      },
    },
    points: { type: "array", description: "要点3つ（各25字以内）", items: { type: "string" } },
    life_tip: { type: "string", description: "暮らしに活かすヒント（40〜80字）。研究結果から言える範囲で、「〜してみるのもいいかも」と控えめに。医療の助言はしない。結びつきが薄ければ「考えるきっかけ」にとどめる" },
    difficulty: { type: "integer", description: "内容の難しさ 1(やさしい)〜3(むずかしい)" },
  },
};

async function explain(client, p) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: `テーマ: ${p.field}\n掲載: ${p.venue || p.source}（${p.peer_reviewed ? "査読あり" : "査読前のプレプリント"}）\nタイトル: ${p.title}\n著者: ${p.authors.slice(0, 5).join(", ")}\n\n要旨:\n${p.abstract}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("refused");
  const j = JSON.parse(res.content.filter(b => b.type === "text").map(b => b.text).join(""));
  j.dialogue = j.dialogue.filter(d => d.text).slice(0, 8);
  j.points = j.points.slice(0, 3);
  j.difficulty = Math.min(3, Math.max(1, j.difficulty | 0));
  return j;
}

let prev = { items: [], skipped: [] };
try { prev = JSON.parse(await readFile(DATA, "utf8")); } catch {}
prev.skipped ||= [];
const seen = new Set([...prev.items.map(it => it.id), ...prev.skipped]);

// 取得：テーマごとの候補リスト
const pools = [];
for (const t of TOPICS) {
  try { pools.push((await europePmc(t)).filter(p => !seen.has(p.id))); } catch (e) { console.warn(String(e)); }
  await sleep(1000);
}
try { pools.push((await arxiv(ARXIV)).filter(p => !seen.has(p.id))); } catch (e) { console.warn(String(e)); }

// テーマが偏らないよう、テーマごとに1件ずつ順番に並べる（同じ論文が複数テーマに出たら最初だけ）
const queue = [], qids = new Set();
for (let round = 0; round < 25; round++)
  for (const pool of pools) {
    const c = pool[round];
    if (c && !qids.has(c.id)) { qids.add(c.id); queue.push(c); }
  }
console.log(`candidates: ${queue.length}`);

const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const client = hasKey ? new Anthropic() : null;
if (!hasKey) console.warn("ANTHROPIC_API_KEY がないため、解説なしで保存します");

const now = day(new Date());
const added = [], skipped = [];
let calls = 0;
const ok = it => client ? !!it.dialogue?.length : true;

// 前回キーがなくて解説が空のものも、今回作れるなら作る
for (const it of client ? prev.items.filter(x => !x.dialogue?.length).slice(0, 3) : []) {
  if (calls >= MAX_CALLS) break;
  calls++;
  try {
    const j = await explain(client, it);
    if (j.life_relevance <= 1) { skipped.push(it.id); it.drop = true; console.log("not life-related, removed", it.id); }
    else { Object.assign(it, j); console.log("explained (retry)", it.id); }
  } catch (e) { console.warn("explain failed", it.id, String(e)); }
}

for (const p of queue) {
  if (added.length >= NEW_PER_RUN || (client && calls >= MAX_CALLS)) break;
  const item = { id: p.id, title: p.title, authors: p.authors.slice(0, 6), more_authors: Math.max(0, p.authors.length - 6),
    published: p.published, field: p.field, source: p.source, venue: p.venue, peer_reviewed: p.peer_reviewed,
    abstract: p.abstract, url: p.url, added: now };
  if (!item.authors.length && p.authorString) item.authors = [p.authorString.replace(/\.$/, "")];
  if (client) {
    calls++;
    try {
      const j = await explain(client, item);
      if (j.life_relevance <= 1) { skipped.push(item.id); console.log("not life-related, skipped", item.id); continue; }
      delete j.life_relevance;
      Object.assign(item, j);
      console.log("explained", item.id);
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) console.warn("rate limited", item.id);
      else if (e instanceof Anthropic.APIError) console.warn(`API error ${e.status}`, item.id, e.message);
      else console.warn("explain failed", item.id, String(e));
      continue; // 次回もう一度候補になる
    }
  }
  if (ok(item)) added.push(item);
}

const kept = prev.items.filter(it => !it.drop).map(({ life_relevance, ...it }) => it);
const items = [...added, ...kept].slice(0, MAX_ITEMS);
if (!added.length && items.length === prev.items.length && !skipped.length && JSON.stringify(items) === JSON.stringify(prev.items)) {
  console.log("no changes"); process.exit(0);
}
await writeFile(DATA, JSON.stringify({ updated: new Date().toISOString(), items, skipped: [...skipped, ...prev.skipped].slice(0, 1000) }, null, 1) + "\n");
console.log(`saved ${items.length} items (+${added.length}, skipped ${skipped.length})`);
