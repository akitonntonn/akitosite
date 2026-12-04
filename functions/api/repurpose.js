// Cloudflare Pages Function: POST /api/repurpose（SNSリパーパス・ツール）
// 1本の元コンテンツを各SNS向けに作り直す。AnthropicのAPIキーはサーバー側に保持する。
// 必要な環境変数（Cloudflareの akitosite プロジェクトに設定）:
//   ANTHROPIC_API_KEY : Anthropic APIキー（sk-ant-...）
// 任意:
//   REPURPOSE_MODEL   : 使用モデル（既定 claude-sonnet-5-5 / 安く速くするなら claude-haiku-5-5）

const DEFAULT_MODEL = "claude-sonnet-5-5";

const PLATFORMS = {
  instagram: {
    name: "Instagram リール",
    guide:
      "縦型リール想定。1行目で手を止めさせるフック。絵文字を自然に使い、保存・シェアしたくなる価値提供型のキャプション。最後に軽いCTA。ハッシュタグは10〜15個(人気タグ+ニッチタグを混在)。",
  },
  tiktok: {
    name: "TikTok",
    guide:
      "最初の2秒で離脱を防ぐ強いフック。口語でテンポよく。トレンド感・共感重視。キャプションは短め。ハッシュタグは3〜5個(広い+具体を混在)。",
  },
  youtube_shorts: {
    name: "YouTube Shorts",
    guide:
      "クリックしたくなる検索最適化されたタイトル(全角40字以内目安)。本文は概要＋補足。関連キーワードを盛り込む。ハッシュタグは3〜5個で #Shorts を含める。",
  },
  x: {
    name: "X (旧Twitter)",
    guide:
      "全角140字以内で完結する本文。言い切り・問いかけで反応を誘う。スレッド化すべきなら1行で提案。ハッシュタグは1〜2個まで。",
  },
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

function buildPrompt({ src, niche, goal, tone, platforms }) {
  const keys = platforms.filter((k) => PLATFORMS[k]);
  const guideLines = keys
    .map((k) => `- ${k} (${PLATFORMS[k].name}): ${PLATFORMS[k].guide}`)
    .join("\n");

  return `あなたはSNSマーケティングとショート動画の専門家です。以下の「元コンテンツ」を、各プラットフォームの文化・最適な長さ・アルゴリズムの特性に合わせて“作り直し(リパーパス)”してください。単なるコピペ流用ではなく、各SNSで最大限伸びるように文章・構成を作り分けてください。

【元コンテンツ】
${src}

【発信者像/ジャンル】${niche || "指定なし（元コンテンツから推測）"}
【投稿の目的】${goal || "おまかせ（最も効果的と思う方向で）"}
【トーン】${tone || "親しみやすい"}

【各プラットフォームの方針】
${guideLines}

【出力ルール】
- 日本語で出力。
- 実際にそのまま投稿できる完成文にする（「〜を書く」などの指示文はNG）。
- hashtags は # を含めた文字列の配列。
- youtube_shorts には title（タイトル）を必ず含める。他プラットフォームの title は null でよい。
- format には、動画/投稿の構成や演出の具体的ヒントを1〜2文で。
- 出力は下記スキーマの JSON のみ。前後に説明文やコードフェンスを付けない。

【JSONスキーマ】
{
  "summary": "元コンテンツの要点を1文で",
  "platforms": {
${keys
  .map(
    (k) =>
      `    "${k}": { "hook": "string", "caption": "string", "title": "string|null", "hashtags": ["string"], "format": "string" }`
  )
  .join(",\n")}
  }
}`;
}

function extractJson(text) {
  if (!text) return null;
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s === -1 || e === -1) return null;
  try {
    return JSON.parse(t.slice(s, e + 1));
  } catch {
    return null;
  }
}

export async function onRequestPost({ request, env }) {
  // このサイトからの送信だけ受け付ける
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ error: "送信元が正しくありません。" }, 403);
  }

  if (!env.ANTHROPIC_API_KEY) {
    return json({ error: "AI生成の設定が完了していません（ANTHROPIC_API_KEY）。" }, 500);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: "送信内容を読み取れませんでした。" }, 400);
  }

  const src = String(data.src ?? "").trim();
  const platforms = Array.isArray(data.platforms)
    ? data.platforms.filter((k) => PLATFORMS[k])
    : [];
  if (src.length < 15) {
    return json({ error: "元コンテンツをもう少し詳しく入力してください。" }, 400);
  }
  if (platforms.length === 0) {
    return json({ error: "プラットフォームを1つ以上選んでください。" }, 400);
  }

  const model = env.REPURPOSE_MODEL || DEFAULT_MODEL;
  const prompt = buildPrompt({
    src: src.slice(0, 8000),
    niche: String(data.niche ?? "").slice(0, 200),
    goal: String(data.goal ?? "").slice(0, 100),
    tone: String(data.tone ?? "").slice(0, 40),
    platforms,
  });

  let apiRes;
  try {
    apiRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 3000,
        messages: [{ role: "user", content: prompt }],
      }),
    });
  } catch {
    return json({ error: "AIサーバーへの接続に失敗しました。" }, 502);
  }

  const result = await apiRes.json().catch(() => null);
  if (!apiRes.ok) {
    console.log("Anthropic API error", apiRes.status, JSON.stringify(result));
    const msg = (result && result.error && result.error.message) || "AI生成でエラーが発生しました。";
    return json({ error: msg }, 502);
  }

  const text = Array.isArray(result?.content)
    ? result.content.map((b) => b.text || "").join("")
    : "";
  const parsed = extractJson(text);
  if (!parsed || !parsed.platforms) {
    return json({ error: "生成結果の解析に失敗しました。もう一度お試しください。" }, 502);
  }

  return json({ result: parsed });
}

export const onRequest = () => json({ error: "POSTのみ受け付けます。" }, 405);
