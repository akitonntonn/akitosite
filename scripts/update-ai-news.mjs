// AIニュースまとめのデータ更新スクリプト（GitHub Actions で毎日実行）
//
// 何をするか:
//  1) 日本語のAIニュースを複数のRSSから収集する（ITmedia AI＋ / Google ニュース）
//  2) Anthropic（Claude）に渡して、重要なものを選び・日本語で短く要約し・ジャンル分けし、
//     「今日のまとめ」も作る。記事のURL・媒体名・日付はAIに作らせず、元データをそのまま使う。
//  3) 結果を ai-news/data.json に書き出す。フロント（ai-news/index.html）はこのJSONを読むだけ。
//
// APIキーが無くても動く:
//  ANTHROPIC_API_KEY が未設定なら、見出し＋RSSの説明文をそのまま使った簡易版で出力する
//  （要約の精度は落ちるがページは表示できる）。キーを設定すると自動で要約版になる。
//
// 環境変数:
//  ANTHROPIC_API_KEY : Anthropic APIキー（sk-ant-...）。GitHub の Secrets に登録する。
//  AI_NEWS_MODEL     : 使うモデル（任意。既定 claude-sonnet-5-5 / 安く速くするなら claude-haiku-5-5）
//
// 使い方: node scripts/update-ai-news.mjs
import { writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const OUT = new URL("../ai-news/data.json", import.meta.url);
const UA =
  "akitosite-ai-news/1.0 (+https://akitosite.com/ai-news/)";
const DEFAULT_MODEL = "claude-sonnet-5-5";
const MODEL = process.env.AI_NEWS_MODEL || DEFAULT_MODEL;

const RECENT_DAYS = 7; // 直近7日の記事だけを対象にする
const MAX_CANDIDATES = 45; // AIに渡す候補の上限
const MAX_ITEMS = 18; // 最終的に載せる記事数の上限

// ジャンルの決まった集合（フロントの絞り込みと合わせる）
const CATEGORIES = [
  "新モデル・製品",
  "研究・技術",
  "ビジネス・投資",
  "規制・社会",
  "活用・ツール",
  "その他",
];

// 収集元のRSS。1つ落ちても他で続けられるよう、個別にtry/catchする。
const GOOGLE_QUERY =
  "生成AI OR 人工知能 OR ChatGPT OR OpenAI OR Anthropic OR Claude OR Gemini OR LLM when:7d";
const FEEDS = [
  {
    name: "ITmedia AI＋",
    url: "https://rss.itmedia.co.jp/rss/2.0/aiplus.xml",
  },
  {
    name: "Google ニュース",
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(
      GOOGLE_QUERY
    )}&hl=ja&gl=JP&ceid=JP:ja`,
    isGoogle: true,
  },
];

/* ------------------------- 小さなユーティリティ ------------------------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// HTMLエンティティを素の文字に戻す
function decodeEntities(s) {
  if (!s) return "";
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#0*39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&hellip;/g, "…")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&"); // &amp; は最後に戻す
}

// タグを落として前後の空白を整える
function stripHtml(s) {
  return decodeEntities(
    String(s || "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

// CDATA/タグを外した、要素のテキスト
function tagText(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  let v = m[1].trim();
  const cdata = v.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) v = cdata[1];
  return decodeEntities(v.replace(/<[^>]+>/g, "").trim());
}

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[\s'"“”‘’\-_.,!?：:；;、。・…()（）\[\]「」【】|｜/]/g, "");

function hostOf(url) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function fetchText(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
      });
      if (r.ok) return await r.text();
      if (r.status === 404 || r.status === 410) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (i === tries - 1) throw e;
    }
    await sleep(1500 * (i + 1));
  }
  throw new Error("fetch failed: " + url);
}

/* ------------------------------- 収集 ------------------------------- */

export function parseFeed(xml, feed) {
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  const out = [];
  for (const block of blocks) {
    let title = tagText(block, "title");
    const link = (tagText(block, "link") || "").trim();
    const desc = stripHtml(
      tagText(block, "description") || tagText(block, "content:encoded") || ""
    );
    const dateStr =
      tagText(block, "pubDate") || tagText(block, "dc:date") || tagText(block, "date");
    const d = dateStr ? new Date(dateStr) : null;

    // 媒体名: Google は <source>、他はフィード名
    let source = feed.name;
    if (feed.isGoogle) {
      const sm = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
      if (sm) source = decodeEntities(sm[1].replace(/<[^>]+>/g, "").trim()) || feed.name;
      // Google の見出しは「タイトル - 媒体名」。末尾の媒体名を削る
      const cut = title.lastIndexOf(" - ");
      if (cut > 10 && title.slice(cut + 3).trim() === source) title = title.slice(0, cut).trim();
    }

    // Google ニュースの description は「見出し＋媒体名」や関連記事リストで、要約として使えない。
    // 他フィードでも、説明文が見出しの焼き直しなら捨てる（カードには見出しだけを出す）。
    let snippet = feed.isGoogle ? "" : desc.slice(0, 400);
    if (snippet && norm(snippet).startsWith(norm(title).slice(0, 24))) snippet = "";

    if (!title || !link) continue;
    out.push({
      title,
      url: link,
      source,
      snippet,
      date: d && !isNaN(d) ? d : null,
    });
  }
  return out;
}

async function collect() {
  const all = [];
  for (const feed of FEEDS) {
    try {
      const xml = await fetchText(feed.url);
      const items = parseFeed(xml, feed);
      console.log(`collected ${items.length} from ${feed.name}`);
      all.push(...items);
    } catch (e) {
      console.warn(`feed failed: ${feed.name} (${String(e)})`);
    }
  }

  // 直近N日に絞る（日付不明は残す）
  const cutoff = Date.now() - RECENT_DAYS * 864e5;
  const recent = all.filter((x) => !x.date || +x.date >= cutoff);

  // 重複を落とす（タイトル正規化 or 同じ記事URL）
  const seen = new Set();
  const uniq = [];
  for (const x of recent) {
    const key = norm(x.title).slice(0, 40);
    const hostPath = hostOf(x.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniq.push({ ...x, host: hostPath });
  }

  // 新しい順。日付不明は後ろ
  uniq.sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));
  return uniq.slice(0, MAX_CANDIDATES);
}

/* ------------------------------- 要約（AI） ------------------------------- */

function extractJson(text) {
  if (!text) return null;
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s === -1 || e === -1) return null;
  try {
    return JSON.parse(t.slice(s, e + 1));
  } catch {
    return null;
  }
}

function buildPrompt(cands) {
  const list = cands
    .map((c, i) => {
      const d = c.date ? c.date.toISOString().slice(0, 10) : "日付不明";
      return `[${i}] (${c.source} / ${d}) ${c.title}${
        c.snippet ? `\n    概要: ${c.snippet}` : ""
      }`;
    })
    .join("\n");

  return `あなたは日本語のAI専門ニュース編集者です。以下は複数のニュースソースから集めた「AI関連ニュースの候補」です。これを読んで、読者（AIに関心のある日本の一般読者）にとって価値の高いニュースを選び、要約してください。

【候補一覧】（先頭の [番号] で各記事を指す）
${list}

【あなたの仕事】
1. 明らかにAIと関係が薄い記事、宣伝色が強すぎる記事、ほぼ同じ内容の重複記事は除外する。
2. 重要・話題性の高い順に最大${MAX_ITEMS}件を選ぶ。
3. 各記事について、日本語で分かりやすい要約を書く。
   - title: 元の見出しを、誇張をやめ簡潔に整えた日本語の見出し（30文字程度まで）。
   - summary: その記事のポイントを1〜2文で（句点込み100文字程度まで）。事実のみ。推測や誇張はしない。
   - category: 次のいずれか1つ → ${CATEGORIES.join(" / ")}
   - importance: 重要度 1〜3（3が最重要）。
   - index: 元の候補の [番号]（整数）。URL等の照合に使う。
4. 全体を見渡した「今日のまとめ」を書く（digest）。2〜3文で、その日のAI界隈の流れが分かるように。

【出力ルール】
- 事実にないことを足さない。元の見出し・概要から読み取れる範囲で書く。
- 出力は下記スキーマのJSONのみ。前後に説明文やコードフェンスを付けない。

【JSONスキーマ】
{
  "digest": "今日のAIニュースの全体まとめ（2〜3文）",
  "items": [
    { "index": 0, "title": "整えた見出し", "summary": "1〜2文の要約", "category": "新モデル・製品", "importance": 3 }
  ]
}`;
}

async function summarize(cands, apiKey) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      messages: [{ role: "user", content: buildPrompt(cands) }],
    }),
  });

  const result = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (result && result.error && result.error.message) || `HTTP ${res.status}`;
    throw new Error("Anthropic API: " + msg);
  }
  const text = Array.isArray(result?.content)
    ? result.content.map((b) => b.text || "").join("")
    : "";
  const parsed = extractJson(text);
  if (!parsed || !Array.isArray(parsed.items)) throw new Error("要約結果の解析に失敗");

  // AIが返したindexで元データ（URL/媒体/日付）に突き合わせる。URL等はAIに作らせない。
  const items = [];
  for (const it of parsed.items) {
    const c = cands[Number(it.index)];
    if (!c) continue;
    const category = CATEGORIES.includes(it.category) ? it.category : "その他";
    items.push({
      title: String(it.title || c.title).trim().slice(0, 80),
      summary: String(it.summary || "").trim().slice(0, 200),
      category,
      importance: [1, 2, 3].includes(Number(it.importance)) ? Number(it.importance) : 2,
      source: c.source,
      date: c.date ? c.date.toISOString().slice(0, 10) : null,
      url: c.url,
    });
  }
  return { digest: String(parsed.digest || "").trim().slice(0, 400), items };
}

/* --------------------------- 簡易版（キー無し） --------------------------- */

function heuristicCategory(text) {
  // キー未設定のときだけ使う簡易判定。具体的なジャンルから先に当てる。
  if (/(規制|法案|法律|政府|省庁|文化庁|著作権|倫理|安全性|リスク|個人情報|プライバシー|ルール整備|ガイドライン)/.test(text))
    return "規制・社会";
  if (/(調達|出資|買収|売上|上場|資金|投資|提携|決算|評価額|企業価値)/.test(text))
    return "ビジネス・投資";
  if (/(論文|研究|ベンチマーク|arxiv|精度|アルゴリズム|学習手法|検証)/.test(text))
    return "研究・技術";
  if (/(使い方|活用|便利|プロンプト|業務効率|導入事例|やってみた|入門)/.test(text))
    return "活用・ツール";
  if (/(発表|リリース|公開|登場|搭載|新型|新モデル|提供開始|アップデート|正式版)/.test(text))
    return "新モデル・製品";
  return "その他";
}

function fallback(cands) {
  const items = cands.slice(0, MAX_ITEMS).map((c) => ({
    title: c.title.slice(0, 80),
    summary: c.snippet ? c.snippet.slice(0, 160) : "",
    category: heuristicCategory(c.title + " " + c.snippet),
    importance: 2,
    source: c.source,
    date: c.date ? c.date.toISOString().slice(0, 10) : null,
    url: c.url,
  }));

  // AI要約が使えないときでも空にならないよう、機械的な「今日のまとめ」を作る
  const counts = {};
  items.forEach((it) => { counts[it.category] = (counts[it.category] || 0) + 1; });
  const top = Object.entries(counts)
    .filter(([c]) => c !== "その他") // 受け皿カテゴリは中心話題として出さない
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([c]) => `「${c}」`);
  const digest = items.length
    ? `本日は生成AI・人工知能に関するニュースを${items.length}件集めました。${
        top.length ? top.join("・") + "の話題が中心です。" : ""
      }気になる見出しを選んで、元記事で詳細をご確認ください。`
    : "";
  return { digest, items };
}

/* ------------------------------- 実行 ------------------------------- */

async function main() {
  const cands = await collect();
  console.log(`candidates: ${cands.length}`);

  // 収集ゼロなら、既存のデータを壊さずに終了する
  if (cands.length === 0) {
    console.warn("no candidates collected. keeping existing data.json");
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  let digest = "";
  let items = [];
  let aiSummarized = false;

  if (apiKey) {
    try {
      const r = await summarize(cands, apiKey);
      digest = r.digest;
      items = r.items;
      aiSummarized = items.length > 0;
    } catch (e) {
      console.warn("AI summarize failed, using fallback: " + String(e));
    }
  } else {
    console.warn("ANTHROPIC_API_KEY not set. using simple (non-AI) version.");
  }

  if (items.length === 0) {
    const r = fallback(cands);
    digest = r.digest;
    items = r.items;
    aiSummarized = false;
  }

  // 重要度→新しい順で並べる
  const rank = { 3: 0, 2: 1, 1: 2 };
  items.sort(
    (a, b) =>
      (rank[a.importance] ?? 1) - (rank[b.importance] ?? 1) ||
      (b.date || "").localeCompare(a.date || "")
  );

  const data = {
    updatedAt: new Date().toISOString(),
    aiSummarized,
    model: aiSummarized ? MODEL : null,
    digest,
    sources: FEEDS.map((f) => f.name),
    count: items.length,
    items,
  };

  await mkdir(new URL("../ai-news/", import.meta.url), { recursive: true });
  await writeFile(OUT, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`wrote ai-news/data.json (${items.length} items, aiSummarized=${aiSummarized})`);
}

// このファイルを直接 `node` で実行したときだけ収集を走らせる（テストからのimportでは走らせない）
const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

export { collect, summarize, fallback, heuristicCategory, stripHtml, decodeEntities };
