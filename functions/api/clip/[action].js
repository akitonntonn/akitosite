// Cloudflare Pages Function: /api/clip/*（AI切り抜き設計図ツールのProプランと生成）
//
//   POST /api/clip/generate  {transcript|url, platform, count, niche, key?}
//        → 切り抜き候補を生成。無料は3本・文字起こし短め。Proは8本・長文OK・1日上限なし。
//   POST /api/clip/checkout  {plan:"month"|"year"}  → Stripe の購入ページURLを返す
//   POST /api/clip/claim     {session_id}           → 購入完了を確かめて会員キーを発行
//   POST /api/clip/status    {key}                  → 会員キーが有効か
//   POST /api/clip/portal    {key}                  → 解約・カード変更の画面（Stripe）のURL
//   POST /api/clip/webhook   （Stripe から）         → 契約変更の通知を受けてキャッシュを消す
//
// 必要な環境変数（Cloudflare の akitosite プロジェクト > 設定 > 変数とシークレット）:
//   ANTHROPIC_API_KEY   : Anthropic APIキー（repurpose と共通。生成に使用）
//   STRIPE_SECRET_KEY   : Stripe シークレットキー（韓国語アプリと共通でOK）
//   LICENSE_SECRET      : 会員キーの署名用の長いランダム文字列（韓国語アプリと共通でOK）
//   CLIP_PRICE_MONTH    : Pro 月額の価格ID（price_...）※このツール用に新規作成
//   CLIP_PRICE_YEAR     : Pro 年額の価格ID（price_...）※このツール用に新規作成
// 任意:
//   CLIP_MODEL          : 使用モデル（既定 claude-sonnet-5-5 / 安く速くするなら claude-haiku-5-5）
//   STRIPE_WEBHOOK_SECRET_CLIP : /api/clip/webhook 用の署名シークレット（whsec_...）
//   CLIP_KV（KVの割り当て）     : あると会員状態を1時間キャッシュして Stripe への問い合わせを減らす

const STRIPE = "https://api.stripe.com/v1";
const STRIPE_VERSION = "2026-11-18.endive";
const INTEGRATION_ID = "clip_finder_pro_checkout";
const ACTIVE = new Set(["active", "trialing", "past_due"]);

const DEFAULT_MODEL = "claude-sonnet-5-5";
const FREE_COUNT = 3;
const PRO_COUNT = 8;
const FREE_TRANSCRIPT = 6000;
const PRO_TRANSCRIPT = 16000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/* ---------- 会員キー（Stripe の顧客IDに HMAC 署名） ---------- */
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sign(env, text) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.LICENSE_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text));
  return b64url(sig).slice(0, 32);
}
async function makeKey(env, customer) { return `ck1.${customer}.${await sign(env, customer)}`; }
async function readKey(env, key) {
  const m = /^ck1\.(cus_[A-Za-z0-9]+)\.([A-Za-z0-9_-]{32})$/.exec(String(key || "").trim());
  if (!m) return null;
  const want = await sign(env, m[1]);
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0 ? m[1] : null;
}

/* ---------- Stripe ---------- */
async function stripe(env, path, { method = "GET", form } = {}) {
  const res = await fetch(STRIPE + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "Stripe-Version": STRIPE_VERSION,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`stripe ${res.status}: ${data?.error?.message || "error"}`);
  return data;
}
function clipPrices(env) {
  return new Set([env.CLIP_PRICE_MONTH, env.CLIP_PRICE_YEAR].filter(Boolean));
}
// このツールのサブスクが有効か（他プロダクトの契約では解錠しない）。KV があれば1時間キャッシュ。
async function membership(env, customer) {
  const ck = `clipmem:${customer}`;
  if (env.CLIP_KV) {
    const hit = await env.CLIP_KV.get(ck);
    if (hit) { try { return JSON.parse(hit); } catch {} }
  }
  const m = await fetchMembership(env, customer);
  if (env.CLIP_KV) await env.CLIP_KV.put(ck, JSON.stringify(m), { expirationTtl: 3600 });
  return m;
}
async function fetchMembership(env, customer) {
  const prices = clipPrices(env);
  const list = await stripe(env, `/subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=10`);
  const subs = (list.data || []).filter(
    (s) => ACTIVE.has(s.status) && (s.items?.data || []).some((it) => prices.has(it.price?.id))
  );
  if (!subs.length) return { active: false };
  const s = subs[0];
  const item = (s.items?.data || []).find((it) => prices.has(it.price?.id)) || s.items?.data?.[0];
  const end = item?.current_period_end ?? s.current_period_end ?? null;
  const interval = item?.price?.recurring?.interval;
  return {
    active: true,
    plan: interval === "year" ? "year" : "month",
    until: end ? end * 1000 : null,
    cancelAtEnd: !!s.cancel_at_period_end,
  };
}

/* ---------- YouTube 字幕の自動取得（ベストエフォート） ---------- */
function parseVideoId(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u; try { u = new URL(s); } catch { return null; }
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
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(2, "0"), rr = String(r).padStart(2, "0");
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
  } catch { return null; }

  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var |<\/script>)/s);
  if (!m) return null;
  let player; try { player = JSON.parse(m[1]); } catch { return null; }

  const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(tracks) || tracks.length === 0) return null;
  const pick =
    tracks.find((t) => t.languageCode === "ja") ||
    tracks.find((t) => t.languageCode === "en") || tracks[0];
  if (!pick?.baseUrl) return null;

  let trackJson;
  try {
    const res = await fetch(pick.baseUrl + "&fmt=json3", { headers });
    if (!res.ok) return null;
    trackJson = await res.json();
  } catch { return null; }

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
    player?.microformat?.playerMicroformatRenderer?.title?.simpleText || "";
  return { transcript: lines.join("\n"), title, lang: pick.languageCode || "" };
}

/* ---------- 生成（Claude） ---------- */
function buildPrompt({ transcript, videoTitle, niche, count, platform }) {
  const plat =
    platform === "tiktok" ? "TikTok" :
    platform === "instagram" ? "Instagram リール" : "YouTube Shorts";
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
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s === -1 || e === -1) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch { return null; }
}
async function handleGenerate(request, env, body) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: "AI生成の設定が完了していません（ANTHROPIC_API_KEY）。" }, 500);

  // Pro 判定（任意のキー。無ければ無料として扱う）
  let isPro = false;
  if (body.key) {
    const customer = await readKey(env, body.key);
    if (customer) { try { isPro = (await membership(env, customer)).active; } catch {} }
  }
  const maxCount = isPro ? PRO_COUNT : FREE_COUNT;
  const maxTranscript = isPro ? PRO_TRANSCRIPT : FREE_TRANSCRIPT;

  let transcript = String(body.transcript ?? "").trim();
  let videoTitle = String(body.videoTitle ?? "").slice(0, 200);
  const url = String(body.url ?? "").trim();
  let transcriptSource = "paste";

  if (transcript.length < 40 && url) {
    const vid = parseVideoId(url);
    if (!vid) return json({ error: "YouTubeのURLを認識できませんでした。URLを確認するか、文字起こしを貼り付けてください。" }, 400);
    const got = await fetchYouTubeTranscript(vid);
    if (!got) return json({ error: "この動画の字幕を自動取得できませんでした。YouTubeの「文字起こしを表示」からコピーして貼り付けてください。", needPaste: true }, 422);
    transcript = got.transcript;
    if (!videoTitle && got.title) videoTitle = got.title;
    transcriptSource = "youtube";
  }
  if (transcript.length < 40) return json({ error: "文字起こしを貼り付けるか、YouTubeのURLを入力してください（40文字以上）。" }, 400);

  const platform = ["youtube_shorts", "tiktok", "instagram"].includes(body.platform) ? body.platform : "youtube_shorts";
  let count = parseInt(body.count, 10);
  if (!Number.isFinite(count) || count < 1) count = 5;
  count = Math.min(count, maxCount);

  const model = env.CLIP_MODEL || DEFAULT_MODEL;
  const truncated = transcript.length > maxTranscript;
  const prompt = buildPrompt({
    transcript: transcript.slice(0, maxTranscript),
    videoTitle, niche: String(body.niche ?? "").slice(0, 200), count, platform,
  });

  let apiRes;
  try {
    apiRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
    });
  } catch { return json({ error: "AIサーバーへの接続に失敗しました。" }, 502); }

  const result = await apiRes.json().catch(() => null);
  if (!apiRes.ok) {
    console.log("Anthropic API error", apiRes.status, JSON.stringify(result));
    const msg = (result && result.error && result.error.message) || "AI生成でエラーが発生しました。";
    return json({ error: msg }, 502);
  }
  const text = Array.isArray(result?.content) ? result.content.map((b) => b.text || "").join("") : "";
  const parsed = extractJson(text);
  if (!parsed || !Array.isArray(parsed.clips)) return json({ error: "生成結果の解析に失敗しました。もう一度お試しください。" }, 502);

  return json({
    result: parsed,
    meta: { transcriptSource, videoTitle: videoTitle || null, truncated, pro: isPro, maxCount },
  });
}

/* ---------- Webhook ---------- */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function verifyStripeSignature(secret, header, raw, toleranceSec = 300) {
  const v1 = []; let t = null;
  for (const kv of String(header || "").split(",")) {
    const i = kv.indexOf("="); if (i < 0) continue;
    const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
    if (k === "t") t = v; else if (k === "v1") v1.push(v);
  }
  if (!t || !v1.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`)));
  return v1.some((sig) => {
    if (sig.length !== want.length) return false;
    let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
    return d === 0;
  });
}
const WATCHED = new Set([
  "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
  "customer.subscription.deleted", "customer.subscription.paused", "customer.subscription.resumed",
  "invoice.paid", "invoice.payment_failed", "charge.refunded", "charge.dispute.created", "radar.early_fraud_warning.created",
]);
async function handleWebhook(request, env) {
  const secret = env.STRIPE_WEBHOOK_SECRET_CLIP;
  if (!secret) return json({ error: "not_configured" }, 503);
  const raw = await request.text();
  if (!(await verifyStripeSignature(secret, request.headers.get("Stripe-Signature"), raw)))
    return json({ error: "bad_signature" }, 400);
  let event; try { event = JSON.parse(raw); } catch { return json({ error: "bad_request" }, 400); }
  if (!WATCHED.has(event.type)) return json({ received: true });
  const obj = event.data?.object || {};
  let customer = typeof obj.customer === "string" ? obj.customer : obj.customer?.id;
  if (!customer && event.type === "radar.early_fraud_warning.created" && typeof obj.charge === "string") {
    try { customer = (await stripe(env, `/charges/${obj.charge}`)).customer || null; } catch {}
  }
  if (customer && env.CLIP_KV) await env.CLIP_KV.delete(`clipmem:${customer}`);
  if (/^(charge\.|radar\.)/.test(event.type) || event.type === "invoice.payment_failed")
    console.log("clip webhook", event.type, event.id, customer || "-");
  return json({ received: true });
}

/* ---------- ルーティング ---------- */
export async function onRequestPost({ request, env, params }) {
  if (params.action === "webhook") {
    try { return await handleWebhook(request, env); }
    catch (e) { console.log("clip webhook error", String(e && e.message)); return json({ error: "server_error" }, 500); }
  }

  const origin = request.headers.get("Origin");
  const self = new URL(request.url);
  if (origin && new URL(origin).host !== self.host) return json({ error: "送信元が正しくありません。" }, 403);

  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  const action = params.action;

  // 生成は無料でも使えるので、課金の設定より先に処理する
  if (action === "generate") {
    try { return await handleGenerate(request, env, body); }
    catch (e) { console.log("clip generate error", String(e && e.message)); return json({ error: "server_error" }, 502); }
  }

  if (!env.STRIPE_SECRET_KEY || !env.LICENSE_SECRET) return json({ error: "not_configured" }, 503);

  try {
    if (action === "checkout") {
      const price = body.plan === "year" ? env.CLIP_PRICE_YEAR : env.CLIP_PRICE_MONTH;
      if (!price) return json({ error: "not_configured" }, 503);
      const base = `${self.protocol}//${self.host}/tools/clip-finder.html`;
      const s = await stripe(env, "/checkout/sessions", {
        method: "POST",
        form: {
          mode: "subscription",
          "line_items[0][price]": price,
          "line_items[0][quantity]": "1",
          success_url: `${base}?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: base,
          locale: "ja",
          allow_promotion_codes: "true",
          integration_identifier: INTEGRATION_ID,
        },
      });
      return json({ url: s.url });
    }

    if (action === "claim") {
      const id = String(body.session_id || "");
      if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return json({ error: "bad_request" }, 400);
      const s = await stripe(env, `/checkout/sessions/${id}`);
      if (s.status !== "complete" || !["paid", "no_payment_required"].includes(s.payment_status) || !s.customer)
        return json({ error: "not_paid" }, 402);
      const customer = typeof s.customer === "string" ? s.customer : s.customer.id;
      return json({ key: await makeKey(env, customer), ...(await membership(env, customer)) });
    }

    const customer = await readKey(env, body.key);
    if (!customer) return json({ error: "bad_key" }, 401);

    if (action === "status") return json(await membership(env, customer));

    if (action === "portal") {
      const s = await stripe(env, "/billing_portal/sessions", {
        method: "POST",
        form: { customer, return_url: `${self.protocol}//${self.host}/tools/clip-finder.html` },
      });
      return json({ url: s.url });
    }

    return json({ error: "not_found" }, 404);
  } catch (e) {
    console.log("clip api error", action, String(e && e.message));
    return json({ error: "server_error" }, 502);
  }
}

export const onRequest = () => json({ error: "POSTのみ受け付けます。" }, 405);
