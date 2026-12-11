// あっきーの論文ナビ：データ更新スクリプト（GitHub Actionsで毎日実行）
// 1) arXiv API から各分野の新着論文を取得（タイトル・著者・要旨のみ。PDF本文は取得しない）
// 2) Claude API で猫の「あっきー」の口調の、中高生にも分かる日本語解説を作る
// 3) papers/data.json に新しい順で保存（最大 MAX_ITEMS 件）
// ANTHROPIC_API_KEY が無い場合は要旨だけ保存し、解説は次回キーがあるときに作る。
// 使い方: cd scripts/papers && npm install && node update-papers.mjs
import { readFile, writeFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";

const DATA = new URL("../../papers/data.json", import.meta.url);
const UA = "akitosite-papers/1.0 ( https://akitosite.com/papers/ )";
const MAX_ITEMS = 60;       // サイトに残す件数
const NEW_PER_RUN = 6;      // 1回で解説を作る最大件数（費用の上限）
const MODEL = "claude-opus-5-5";

// 分野：arXivのカテゴリと、サイトでの表示名
const FIELDS = [
  { cat: "cs.AI", label: "AI" },
  { cat: "cs.CL", label: "ことば×AI" },
  { cat: "cs.CV", label: "画像×AI" },
  { cat: "astro-ph.EP", label: "宇宙・惑星" },
  { cat: "q-bio.NC", label: "脳科学" },
  { cat: "physics.soc-ph", label: "社会と物理" },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => (s || "").replace(/\s+/g, " ").trim();
const decode = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(clean(m[1])) : ""; };

async function arxiv(cat, n = 8) {
  const url = `https://export.arxiv.org/api/query?search_query=cat:${cat}&sortBy=submittedDate&sortOrder=descending&max_results=${n}`;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.ok) {
      const xml = await r.text();
      return xml.split("<entry>").slice(1).map(e => {
        const absUrl = tag(e, "id");
        return {
          id: absUrl.replace(/^https?:\/\/arxiv\.org\/abs\//, "").replace(/v\d+$/, ""),
          title: tag(e, "title"),
          abstract: tag(e, "summary"),
          authors: [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map(m => decode(clean(m[1]))),
          published: tag(e, "published").slice(0, 10),
        };
      }).filter(p => p.id && p.title);
    }
    await sleep(5000 * (i + 1));
  }
  throw new Error("arXiv request failed: " + cat);
}

const SYSTEM = `あなたは論文解説サイトの案内役、猫の「あっきー」です。
あっきーは本と研究が大好きな、まるメガネの茶トラ猫。好奇心旺盛でちょっとくいしんぼう。一人称は「ボク」、読者を「キミ」と呼ぶ。
口調は親しみやすいタメ口で、ときどき語尾に「にゃ」がつく（「にゃ」は全セリフの半分以下、1セリフに1回まで）。猫らしいたとえ（ひなたぼっこ、毛づくろい、おやつ等）をたまに使ってよい。
役目：論文の要旨（英語）を読んで、専門知識のない中高生でも分かる日本語で解説すること。
ルール：
- 要旨に書かれていることだけを根拠にする。書かれていない数値・結果・応用を作らない。分からない点は「要旨からは分からない」と正直に言う。
- 専門用語は使うなら必ず身近なたとえで言い換える。
- 誇張しない（「世界を変える」等の煽りは禁止）。
- 1つのセリフは60字以内。`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title_ja", "oneliner", "dialogue", "points", "difficulty"],
  properties: {
    title_ja: { type: "string", description: "論文タイトルの自然な日本語訳（40字以内）" },
    oneliner: { type: "string", description: "この研究をひとことで（30字以内）" },
    dialogue: {
      type: "array",
      description: "あっきーが読者に話しかける解説セリフ5〜7個。つかみ→何が問題？→何をした？→何が分かった？→なぜ大事？→ひとこと感想 の順",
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
    difficulty: { type: "integer", description: "内容の難しさ 1(やさしい)〜3(むずかしい)" },
  },
};

async function explain(client, p, label) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: `分野: ${label}\nタイトル: ${p.title}\n著者: ${p.authors.slice(0, 5).join(", ")}\n\n要旨:\n${p.abstract}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("refused");
  const text = res.content.filter(b => b.type === "text").map(b => b.text).join("");
  const j = JSON.parse(text);
  j.dialogue = j.dialogue.filter(d => d.text).slice(0, 8);
  j.points = j.points.slice(0, 3);
  j.difficulty = Math.min(3, Math.max(1, j.difficulty | 0));
  return j;
}

let prev = { items: [] };
try { prev = JSON.parse(await readFile(DATA, "utf8")); } catch {}
const known = new Map(prev.items.map(it => [it.id, it]));

const fresh = [];
for (const f of FIELDS) {
  try {
    for (const p of await arxiv(f.cat)) if (!known.has(p.id) && !fresh.some(x => x.id === p.id)) fresh.push({ ...p, field: f.label });
  } catch (e) { console.warn(String(e)); }
  await sleep(3500); // arXiv API のお願い：3秒に1回まで
}

// 分野が偏らないよう、分野ごとに1件ずつ順番に選ぶ
const picked = [];
for (let round = 0; picked.length < NEW_PER_RUN && round < 10; round++)
  for (const f of FIELDS) {
    const c = fresh.filter(p => p.field === f.label)[round];
    if (c && picked.length < NEW_PER_RUN) picked.push(c);
  }

const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const client = hasKey ? new Anthropic() : null;
if (!hasKey) console.warn("ANTHROPIC_API_KEY がないため、解説なしで保存します");

// 前回キーがなくて解説が空のものも、今回作れるなら作る
const retry = hasKey ? prev.items.filter(it => !it.dialogue?.length).slice(0, 3) : [];

const added = [];
for (const p of [...picked, ...retry]) {
  const item = known.get(p.id) || {
    id: p.id, title: p.title, authors: p.authors.slice(0, 6), more_authors: Math.max(0, p.authors.length - 6),
    published: p.published, field: p.field, abstract: p.abstract,
    url: `https://arxiv.org/abs/${p.id}`, added: new Date().toISOString().slice(0, 10),
  };
  if (client) {
    try { Object.assign(item, await explain(client, item, item.field)); console.log("explained", item.id); }
    catch (e) {
      if (e instanceof Anthropic.RateLimitError) console.warn("rate limited", item.id);
      else if (e instanceof Anthropic.APIError) console.warn(`API error ${e.status}`, item.id, e.message);
      else console.warn("explain failed", item.id, String(e));
    }
  }
  if (!known.has(item.id)) added.push(item);
}

const items = [...added, ...prev.items].slice(0, MAX_ITEMS);
if (!added.length && !retry.length) { console.log("no new papers"); process.exit(0); }
await writeFile(DATA, JSON.stringify({ updated: new Date().toISOString(), items }, null, 1) + "\n");
console.log(`saved ${items.length} items (+${added.length})`);
