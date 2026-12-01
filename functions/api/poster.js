// Cloudflare Pages Function: POST /api/poster（BAR AIポスターの画像生成）
//
// 必要な環境変数（Cloudflareの akitosite プロジェクト > 設定 > 変数とシークレット）:
//   GEMINI_API_KEY      : Google AI Studio で発行したAPIキー（必須・シークレットで登録）
// 任意:
//   GEMINI_IMAGE_MODEL  : 使う画像モデル（既定: gemini-3.1-flash-image）
//   POSTER_PASSCODE     : 設定すると、この合言葉を入れた人だけ生成できる（店内で口頭やPOPで伝える用。
//                         ネットの誰でも生成できてAPI料金がかさむのを防ぐ）
//
// お客様の写真はサーバーに保存せず、Gemini API に渡して結果を返すだけです。

const DEFAULT_MODEL = "gemini-3.1-flash-image";
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // base64デコード後のおおよその上限

// プロンプトはサーバー側で固定（フロントから任意のプロンプトは受け付けない）
const STYLE_PROMPTS = {
  "fantasy-tavern":
    "the person as a legendary traveler in a fantasy tavern, warm candlelight and amber glow, wooden beams, goblets, cinematic fantasy movie poster lighting",
  "kpop-poster":
    "the person as a glamorous K-pop idol on a neon concert stage, pink and cyan stage lights, light beams and haze, confident pose, high-end album cover photography",
  "manga-memory":
    "the person drawn as the main character of a Japanese manga panel, bold ink lines, screentone shading, speed lines, enjoying a fun night at a stylish bar, with pink neon accents",
  "neon-vip":
    "the person as the VIP of the night in a luxury neon-lit bar, dark background, purple and blue neon lights, cocktails on the counter, premium nightlife editorial photography",
};

const MOOD_PROMPTS = {
  cool: "cool and stylish mood",
  cute: "cute, bright and cheerful mood",
  funny: "playful, funny and energetic mood",
  luxury: "luxurious, elegant and premium mood",
  mysterious: "mysterious, moody and dramatic mood",
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const buildPrompt = (styleId, mood, hasPhoto) => {
  const scene = STYLE_PROMPTS[styleId];
  const tone = MOOD_PROMPTS[mood] || MOOD_PROMPTS.cool;
  const subject = hasPhoto
    ? "Use the person in the attached photo as the subject. Keep their face, hairstyle and overall likeness recognizable."
    : "Create an original stylish adult character as the subject.";
  return [
    "Create a vertical 9:16 commemorative poster illustration for a guest at a bar in Osaka.",
    subject,
    `Scene: ${scene}.`,
    `Overall tone: ${tone}.`,
    "Place the subject in the upper-middle of the frame and keep the bottom third darker and less busy, because a name and title will be overlaid there later.",
    "Do not add any text, letters, logos, watermarks or captions to the image.",
    "Keep it tasteful and suitable for sharing on social media.",
  ].join(" ");
};

const parseDataUrl = (dataUrl) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
};

export async function onRequestPost({ request, env }) {
  // このサイトからの送信だけ受け付ける
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ error: "forbidden" }, 403);
  }

  if (!env.GEMINI_API_KEY) {
    return json({ error: "not_configured", message: "画像生成の準備中です（APIキー未設定）" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  if (env.POSTER_PASSCODE && String(body.passcode || "").trim() !== env.POSTER_PASSCODE) {
    return json({ error: "passcode_required", message: "合言葉が違います" }, 401);
  }

  const styleId = String(body.styleId || "");
  if (!STYLE_PROMPTS[styleId]) return json({ error: "bad_style" }, 400);
  const mood = String(body.mood || "");

  let photo = null;
  if (body.image) {
    photo = parseDataUrl(body.image);
    if (!photo) return json({ error: "bad_image", message: "写真の形式が読み取れませんでした" }, 400);
    if (photo.data.length * 0.75 > MAX_IMAGE_BYTES) {
      return json({ error: "image_too_large", message: "写真のサイズが大きすぎます" }, 413);
    }
  }

  const parts = [{ text: buildPrompt(styleId, mood, Boolean(photo)) }];
  if (photo) parts.push({ inline_data: { mime_type: photo.mimeType, data: photo.data } });

  const model = env.GEMINI_IMAGE_MODEL || DEFAULT_MODEL;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: "9:16" },
        },
      }),
    },
  );

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 500);
    console.log("gemini error", res.status, detail);
    const busy = res.status === 429;
    return json(
      {
        error: busy ? "busy" : "upstream_error",
        message: busy ? "混み合っています。少し待ってからもう一度お試しください" : "画像の生成に失敗しました",
      },
      502,
    );
  }

  const data = await res.json();
  const outParts = data?.candidates?.[0]?.content?.parts || [];
  const img = outParts.map((p) => p.inlineData || p.inline_data).find((d) => d && d.data);
  if (!img) {
    // 安全フィルタなどで画像が返らなかったとき
    console.log("gemini no image", JSON.stringify(data).slice(0, 500));
    return json(
      { error: "no_image", message: "この写真では生成できませんでした。別の写真かスタイルでお試しください" },
      422,
    );
  }

  const mime = img.mimeType || img.mime_type || "image/png";
  return json({ image: `data:${mime};base64,${img.data}` });
}
