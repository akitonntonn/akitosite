// Cloudflare Pages Function: POST /api/clip-finder（AI切り抜き設計図ツール）
// 長尺動画の「文字起こし（テキスト）」だけを解析し、縦型ショート向けの切り抜き候補
// （タイムスタンプ／バズり度／タイトル／フック／キャプション／ハッシュタグ）を返す。
// 動画そのものは一切処理しないので、サーバー負荷は repurpose.js と同程度（テキスト→AIのみ）。
//
// 必要な環境変数（Cloudflare の akitosite プロジェクトに設定）:
//   ANTHROPIC_API_KEY : Anthropic APIキー（sk-ant-...）
// 任意:
//   CLIP_MODEL        : 使用モデル（既定 claude-sonnet-5-5 / 安く速くするなら claude-haiku-5-5）

const DEFAULT_MODEL = "claude-sonnet-5-5";
const MAX_TRANSCRIPT = 16000; // 文字数の上限（コスト管理）

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

// ---- YouTube 字幕の自動取得（ベストエフォート。失敗したら null を返す）----
function parseVideoId(input) {
  if (!input) return null;
  const s = String(input).trim();
  // 生のID（11文字）
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.replace(/^www\./, "");
  if (host === "youtu.be") return u.pathname.slice(1, 12) || null;
  if (host.endsWith("youtube.com")) {
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const m = u.pathname.match(/\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
    if (m) return m[2];
  }
  return null;
}

function secToClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const rr = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${rr}` : `${m}:${rr}`;
}

async function fetchYouTubeTranscript(videoId) {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36",
    "Accept-Language": "ja,en;q=0.8",
  };
  let html;
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=ja`, { headers });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }

  // ytInitialPlayerResponse から字幕トラック一覧を取り出す
  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var |<\/script>)/s);
  if (!m) return null;
  let player;
  try { player = JSON.parse(m[1]); } catch { return null; }

  const tracks =
    player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(tracks) || tracks.length === 0) return null;

  // 日本語 → 英語 → 先頭、の優先で選ぶ
  const pick =
    tracks.find((t) => t.languageCode === "ja") ||
    tracks.find((t) => t.languageCode === "en") ||
    tracks[0];
  if (!pick?.baseUrl) return null;

  let trackJson;
  try {
    const res = await fetch(pick.baseUrl + "&fmt=json3", { headers });
    if (!res.ok) return null;
    trackJson = await res.json();
  } catch {
    return null;
  }

  const events = trackJson?.events;
  if (!Array.isArray(events)) return null;

  const lines = [];
  for (const ev of events) {
    if (!ev.segs) continue;
    const text = ev.segs.map((sg) => sg.utf8 || "").join("").replace(/\n+/g, " ").trim();
    if (!text) continue;
    lines.push(`[${secToClock((ev.tStartMs || 0) / 1000)}] ${text}`);
  }
  if (lines.length === 0) return null;

  const title =
    player?.videoDetails?.title ||
    (player?.microformat?.playerMicroformatRenderer?.title?.simpleText) ||
    "";
  return { transcript: lines.join("\n"), title, lang: pick.languageCode || "" };
}

// ---- プロンプト ----
function buildPrompt({ transcript, videoTitle, niche, count, platform }) {
  const plat =
    platform === "tiktok" ? "TikTok" :
    platform === "instagram" ? "Instagram リール" :
    "YouTube Shorts";

  return `あなたは登録者を伸ばしてきたショート動画編集者／切り抜きのプロです。以下は1本の長尺動画の「文字起こし」です（各行の先頭 [m:ss] はおおよその開始時間）。この動画から、縦型ショート（${plat}）にして最も伸びそうな"切り抜き候補"を選び、設計図を作ってください。

${videoTitle ? `【元動画のタイトル】${videoTitle}\n` : ""}【発信者像/ジャンル】${niche || "指定なし（文字起こしから推測）"}
【狙うプラットフォーム】${plat}
【欲しい切り抜き本数】${count}本（伸びる見込みが高い順）

【文字起こし】
${transcript}

【選び方のコツ】
- 1本あたり15〜60秒におさまる、意味の切れ目が自然な区間を選ぶ。
- 感情が動く／結論・オチ・衝撃の事実／意外性／共感・あるある／ノウハウの核心、など単体で成立する箇所を優先。
- タイムスタンプは文字起こしの [m:ss] に忠実に。start は少し手前の"入り"から取る。

【各切り抜きに付ける項目】
- start / end : "m:ss" 形式（文字起こしの時間に基づく）
- duration : おおよその秒数（例 "38秒"）
- score : 0〜100 のバズり見込みスコア
- score_reason : なぜ伸びると判断したかを1文で
- title : その切り抜き用の、クリックしたくなる縦型タイトル（全角25字前後）
- hook : 最初の1〜2秒で離脱を防ぐ一言（画面に出すテロップ想定）
- caption : そのまま使える投稿キャプション（2〜4文）
- hashtags : # を含むハッシュタグ配列（${plat}の作法に合わせ、人気+ニッチを混在）
- edit_note : 編集・演出の具体ヒント1文（テロップ/カット/BGM/ズームなど）

【出力ルール】
- 日本語で出力。
- score が高い順に並べる。
- 出力は下記スキーマの JSON のみ。前後に説明文やコードフェンスを付けない。

【JSONスキーマ】
{
  "summary": "この動画全体の要点を1文で",
  "clips": [
    { "start": "m:ss", "end": "m:ss", "duration": "string", "score": 0, "score_reason": "string", "title": "string", "hook": "string", "caption": "string", "hashtags": ["string"], "edit_note": "string" }
  ]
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

  let transcript = String(data.transcript ?? "").trim();
  let videoTitle = String(data.videoTitle ?? "").slice(0, 200);
  const url = String(data.url ?? "").trim();
  let transcriptSource = "paste";

  // 文字起こしが未入力で URL があれば、字幕の自動取得を試みる
  if (transcript.length < 40 && url) {
    const vid = parseVideoId(url);
    if (!vid) {
      return json({ error: "YouTubeのURLを認識できませんでした。URLを確認するか、文字起こしを貼り付けてください。" }, 400);
    }
    const got = await fetchYouTubeTranscript(vid);
    if (!got) {
      return json({
        error: "この動画の字幕を自動取得できませんでした。YouTubeの「文字起こしを表示」からコピーして貼り付けてください。",
        needPaste: true,
      }, 422);
    }
    transcript = got.transcript;
    if (!videoTitle && got.title) videoTitle = got.title;
    transcriptSource = "youtube";
  }

  if (transcript.length < 40) {
    return json({ error: "文字起こしを貼り付けるか、YouTubeのURLを入力してください（40文字以上）。" }, 400);
  }

  const platform = ["youtube_shorts", "tiktok", "instagram"].includes(data.platform)
    ? data.platform
    : "youtube_shorts";
  let count = parseInt(data.count, 10);
  if (!Number.isFinite(count) || count < 1) count = 5;
  count = Math.min(count, 8);

  const model = env.CLIP_MODEL || DEFAULT_MODEL;
  const prompt = buildPrompt({
    transcript: transcript.slice(0, MAX_TRANSCRIPT),
    videoTitle,
    niche: String(data.niche ?? "").slice(0, 200),
    count,
    platform,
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
        max_tokens: 4000,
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
  if (!parsed || !Array.isArray(parsed.clips)) {
    return json({ error: "生成結果の解析に失敗しました。もう一度お試しください。" }, 502);
  }

  return json({
    result: parsed,
    meta: { transcriptSource, videoTitle: videoTitle || null, truncated: transcript.length > MAX_TRANSCRIPT },
  });
}

export const onRequest = () => json({ error: "POSTのみ受け付けます。" }, 405);
