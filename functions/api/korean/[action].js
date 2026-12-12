// Cloudflare Pages Function: /api/korean/*（韓国語単語アプリ「하루 열 단어」のプレミアム会員）
//
//   POST /api/korean/checkout {plan:"month"|"year"}   → Stripe の購入ページURLを返す
//   POST /api/korean/claim    {session_id}             → 購入完了を確かめて会員キーを発行
//   POST /api/korean/status   {key}                    → 会員キーが有効か（サブスクが続いているか）
//   POST /api/korean/portal   {key}                    → 解約・カード変更の画面（Stripe）のURL
//   POST /api/korean/words    {key, exclude[]}         → 会員だけ：AIで新しい単語・フレーズを10件
//   POST /api/korean/webhook  （Stripe から）           → 契約の変更・支払い失敗・返金・不審請求の通知を受ける
//
// 必要な環境変数（Cloudflare の akitosite プロジェクト > 設定 > 変数とシークレット）:
//   STRIPE_SECRET_KEY   : Stripe のシークレットキー（sk_live_... / テスト中は sk_test_...）
//   STRIPE_PRICE_MONTH  : 月額480円の価格ID（price_...）
//   STRIPE_PRICE_YEAR   : 年額3,800円の価格ID（price_...）
//   LICENSE_SECRET      : 会員キーの署名に使う長いランダム文字列（一度決めたら変えない）
//   STRIPE_WEBHOOK_SECRET: Webhook の署名シークレット（whsec_...）
//   ANTHROPIC_API_KEY   : Claude API のキー（AIで単語を増やす機能に使う）
// 任意:
//   CLAUDE_MODEL        : 使うモデル（既定 claude-opus-5-5）
//   AI_DAILY_LIMIT      : 1人1日あたりのAI生成回数の上限（既定 10回＝100語）
//   KOREAN_KV（KVの割り当て）: あると AI_DAILY_LIMIT を守れる。ないと上限は数えられない。
//                        会員状態も1時間だけ覚えておき（Webhook が来たら消す）、Stripe への問い合わせを減らす

const STRIPE = "https://api.stripe.com/v1";
const STRIPE_VERSION = "2026-11-18.endive"; // 返ってくるデータの形が変わらないよう固定
const INTEGRATION_ID = "haru_premium_checkout_qkzmtvra"; // ダッシュボードで購入の流れを見分ける目印
const ENGLISH_PLANS = { month: 480, year: 3800 };
const ACTIVE = new Set(["active", "trialing", "past_due"]);

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/* ---------- 会員キー（Stripe の顧客IDに HMAC 署名を付けたもの） ---------- */
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sign(env, text) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.LICENSE_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text));
  return b64url(sig).slice(0, 32);
}
async function makeKey(env, customer) { return `hk1.${customer}.${await sign(env, customer)}`; }
async function readKey(env, key) {
  const m = /^hk1\.(cus_[A-Za-z0-9]+)\.([A-Za-z0-9_-]{32})$/.exec(String(key || "").trim());
  if (!m) return null;
  const want = await sign(env, m[1]);
  // 長さが同じ文字列の比較（時間差で推測されにくいように全部比べる）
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
// サブスクの状態。KV があれば1時間覚えておく（契約が変わると Webhook で消える）
async function membership(env, customer) {
  const ck = `learning-mem:${customer}`;
  if (env.KOREAN_KV) {
    const hit = await env.KOREAN_KV.get(ck);
    if (hit) { try { return JSON.parse(hit); } catch {} }
  }
  const m = await fetchMembership(env, customer);
  if (env.KOREAN_KV) await env.KOREAN_KV.put(ck, JSON.stringify(m), { expirationTtl: 3600 });
  return m;
}
function learningPriceIds(env) {
  return [env.STRIPE_PRICE_MONTH, env.STRIPE_PRICE_YEAR].filter(Boolean);
}
async function fetchMembership(env, customer) {
  const list = await stripe(env, `/subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=10`);
  const eligible = learningPriceIds(env);
  const subs = (list.data || []).filter((s) => ACTIVE.has(s.status));
  for (const s of subs) {
    const item = s.items?.data?.find((entry) => eligible.includes(entry.price?.id));
    if (!item) continue;
    const end = item.current_period_end ?? s.current_period_end ?? null;
    return {
      active: true,
      plan: item.price.recurring?.interval === "year" ? "year" : "month",
      until: end ? end * 1000 : null,
      cancelAtEnd: !!s.cancel_at_period_end,
    };
  }
  return { active: false };
}

/* ---------- AI（Claude API）で単語を作る ---------- */
const THEMES = ["日常会話", "カフェ・レストラン", "ショッピング", "K-POP・推し活", "韓国ドラマのセリフ", "恋愛", "友達とのLINE",
  "職場", "学校", "旅行・観光", "交通", "天気と季節", "感情表現", "趣味", "健康・病院", "家・家事", "料理",
  "スラング・若者言葉", "あいづち", "お願い・断り", "ニュース・社会", "ことわざ・慣用句"];
const WORDS_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          ko: { type: "string" },
          ja: { type: "string" },
          t: { type: "string", enum: ["w", "p"] },
        },
        required: ["ko", "ja", "t"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};
async function generateWords(env, exclude) {
  const theme = THEMES[Math.floor(Math.random() * THEMES.length)];
  const prompt = `日本語を母語とする学習者向けの韓国語単語アプリに、テーマ「${theme}」で、実際の会話やSNS・ドラマでよく使う韓国語の単語またはフレーズを10件追加してください。
レベルは中級〜上級。単語とフレーズを半々くらいにしてください。
日本語訳は短く自然に（ニュアンスがあれば括弧で補足）。韓国語は正しいつづりと分かち書きで。
次の語はすでにアプリにあるので使わないでください: ${exclude.join(", ")}`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2026-10-21",
      "anthropic-beta": "server-side-fallback-2026-07-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: env.CLAUDE_MODEL || "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: WORDS_SCHEMA } },
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`claude ${res.status}: ${data?.error?.message || "error"}`);
  if (data.stop_reason === "refusal" || data.stop_reason === "max_tokens") throw new Error(`claude stop: ${data.stop_reason}`);
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  const parsed = JSON.parse(text);
  const norm = (s) => s.replace(/[\s?!.,~]/g, "");
  const seen = new Set(exclude.map(norm));
  const out = [];
  for (const x of parsed.items || []) {
    if (!x || typeof x.ko !== "string" || typeof x.ja !== "string") continue;
    const ko = x.ko.trim(), ja = x.ja.trim();
    if (!ko || !ja || ko.length > 40 || ja.length > 60 || !/[가-힣]/.test(ko) || seen.has(norm(ko))) continue;
    seen.add(norm(ko));
    out.push({ ko, ja, t: x.t === "p" ? "p" : "w" });
    if (out.length >= 10) break;
  }
  return { theme, items: out };
}
// 1人1日の回数を数える（KV があるときだけ）
async function underDailyLimit(env, customer) {
  if (!env.KOREAN_KV) return true;
  const limit = Number(env.AI_DAILY_LIMIT || 10);
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 日本時間の日付
  const k = `ai:${customer}:${day}`;
  const n = Number((await env.KOREAN_KV.get(k)) || 0);
  if (n >= limit) return false;
  await env.KOREAN_KV.put(k, String(n + 1), { expirationTtl: 2 * 86400 });
  return true;
}

/* ---------- Webhook（Stripe からの通知） ---------- */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function verifyStripeSignature(secret, header, raw, toleranceSec = 300) {
  const v1 = [];
  let t = null;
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
// 通知のたびに、その顧客の覚えておいた会員状態を消す（次の確認で Stripe から読み直す）
const WATCHED = new Set([
  "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
  "customer.subscription.deleted", "customer.subscription.paused", "customer.subscription.resumed",
  "invoice.paid", "invoice.payment_failed", "charge.refunded", "charge.dispute.created", "radar.early_fraud_warning.created",
]);
async function handleWebhook(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "not_configured" }, 503);
  const raw = await request.text();
  if (!(await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, request.headers.get("Stripe-Signature"), raw)))
    return json({ error: "bad_signature" }, 400);
  let event; try { event = JSON.parse(raw); } catch { return json({ error: "bad_request" }, 400); }
  if (!WATCHED.has(event.type)) return json({ received: true });
  const obj = event.data?.object || {};
  let customer = typeof obj.customer === "string" ? obj.customer : obj.customer?.id;
  // 不審請求の警告には顧客IDが直接ないので、請求から調べる
  if (!customer && event.type === "radar.early_fraud_warning.created" && typeof obj.charge === "string") {
    try { customer = (await stripe(env, `/charges/${obj.charge}`)).customer || null; } catch {}
  }
  if (customer && env.KOREAN_KV) await env.KOREAN_KV.delete(`learning-mem:${customer}`);
  // 返金・異議申し立て・不審請求はログに残す（Cloudflare のログと Stripe ダッシュボードで確認して対応）
  if (/^(charge\.|radar\.)/.test(event.type) || event.type === "invoice.payment_failed")
    console.log("stripe webhook", event.type, event.id, customer || "-");
  return json({ received: true });
}

/* ---------- ルーティング ---------- */
export async function onRequestPost({ request, env, params }) {
  if (params.action === "webhook") {
    try { return await handleWebhook(request, env); }
    catch (e) { console.log("korean webhook error", String(e && e.message)); return json({ error: "server_error" }, 500); }
  }
  const origin = request.headers.get("Origin");
  const self = new URL(request.url);
  if (origin && origin !== self.origin) return json({ error: "forbidden" }, 403);
  let body = {};
  try { body = (await request.json()) || {}; } catch { body = {}; }
  const action = params.action;
  const english = body?.app === "english";
  const liveSite = self.hostname === "akitosite.com";
  const billingReady = !!(env.STRIPE_SECRET_KEY && env.LICENSE_SECRET
    && (!liveSite || /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY)));
  const plans = {
    month: billingReady && !!env.STRIPE_PRICE_MONTH,
    year: billingReady && !!env.STRIPE_PRICE_YEAR,
  };
  if (action === "availability") return json({ plans });

  if (!env.STRIPE_SECRET_KEY || !env.LICENSE_SECRET) return json({ error: "not_configured" }, 503);

  try {
    if (action === "checkout") {
      if (english && !Object.hasOwn(ENGLISH_PLANS, body.plan)) return json({ error: "bad_request" }, 400);
      if (english && !plans[body.plan]) return json({ error: "not_configured" }, 503);
      const price = body.plan === "year" ? env.STRIPE_PRICE_YEAR : env.STRIPE_PRICE_MONTH;
      if (!price) return json({ error: "not_configured" }, 503);
      if (english) {
        const configuredPrice = await stripe(env, `/prices/${encodeURIComponent(price)}`);
        if (!configuredPrice.active || configuredPrice.currency !== "jpy"
          || configuredPrice.unit_amount !== ENGLISH_PLANS[body.plan]
          || configuredPrice.recurring?.interval !== body.plan
          || configuredPrice.recurring?.interval_count !== 1) {
          return json({ error: "not_configured" }, 503);
        }
      }
      const base = self.origin + (english ? "/english/premium" : "/korean/");
      const s = await stripe(env, "/checkout/sessions", {
        method: "POST",
        form: {
          mode: "subscription",
          "line_items[0][price]": price,
          "line_items[0][quantity]": "1",
          success_url: `${base}?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: base,
          locale: "ja",
          ...(english ? {
            "metadata[learning_app]": "english",
            "custom_text[submit][message]": "選択した料金が初回と更新ごとに請求されます。解約するまで自動更新されます。アプリのプレミアム画面から解約でき、お支払い済みの期間終了までご利用いただけます。",
          } : { allow_promotion_codes: "true", integration_identifier: INTEGRATION_ID }),
        },
      });
      return json({ url: s.url });
    }

    if (action === "claim") {
      const id = String(body.session_id || "");
      if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return json({ error: "bad_request" }, 400);
      const s = await stripe(env, `/checkout/sessions/${id}`);
      if (s.mode !== "subscription" || s.status !== "complete"
        || !["paid", "no_payment_required"].includes(s.payment_status) || !s.customer)
        return json({ error: "not_paid" }, 402);
      const customer = typeof s.customer === "string" ? s.customer : s.customer.id;
      const member = await fetchMembership(env, customer);
      if (!member.active) return json({ error: "not_member" }, 402);
      if (env.KOREAN_KV) await env.KOREAN_KV.delete(`learning-mem:${customer}`);
      return json({ key: await makeKey(env, customer), ...member });
    }

    const customer = await readKey(env, body.key);
    if (!customer) return json({ error: "bad_key" }, 401);

    if (action === "status") return json(await membership(env, customer));

    if (action === "portal") {
      const s = await stripe(env, "/billing_portal/sessions", {
        method: "POST",
        form: { customer, return_url: self.origin + (english ? "/english/premium" : "/korean/") },
      });
      return json({ url: s.url });
    }

    if (action === "words") {
      if (!env.ANTHROPIC_API_KEY) return json({ error: "not_configured" }, 503);
      const m = await membership(env, customer);
      if (!m.active) return json({ error: "not_member" }, 402);
      if (!(await underDailyLimit(env, customer))) return json({ error: "daily_limit" }, 429);
      const exclude = (Array.isArray(body.exclude) ? body.exclude : [])
        .filter((s) => typeof s === "string").map((s) => s.slice(0, 40)).slice(-300);
      return json(await generateWords(env, exclude));
    }

    return json({ error: "not_found" }, 404);
  } catch (e) {
    console.log("korean api error", action, String(e && e.message));
    return json({ error: "server_error" }, 502);
  }
}
