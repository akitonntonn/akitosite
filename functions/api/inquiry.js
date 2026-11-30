// Cloudflare Pages Function: POST /api/inquiry（AKT Webページのお問い合わせフォーム）
// Cloudflareの akitosite プロジェクトに GITHUB_TOKEN / GITHUB_REPO を設定すると動きます
// フォームの送信内容を GitHub Issue（inquiry ラベル付き）にする。
// 必要な環境変数（Cloudflareの管理画面で設定）:
//   GITHUB_TOKEN : Fine-grainedトークン（このリポジトリのみ・Issues: Read and write）
//   GITHUB_REPO  : "owner/repo"（例: akitonntonn/hp-subscription）

const LIMITS = { name: 100, company: 100, email: 200, plan: 50, message: 3000 };
const PLANS = ["まだ決めていない", "ライト", "スタンダード", "プレミアム"];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

// お客さんの入力で誰かに通知が飛んだり表示が崩れたりしないよう、@メンションとHTML/Markdownを無効化
const clean = (s, max) =>
  String(s ?? "")
    .slice(0, max)
    .replace(/[<>]/g, (c) => (c === "<" ? "＜" : "＞"))
    .replace(/@/g, "＠")
    .replace(/\|/g, "｜")
    .replace(/```/g, "ˋˋˋ")
    .trim();

export async function onRequestPost({ request, env }) {
  // このサイトからの送信だけ受け付ける
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ error: "送信元が正しくありません。" }, 403);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: "送信内容を読み取れませんでした。" }, 400);
  }

  // ハニーポット：人間はこの欄を空のまま送る
  if (data.website) return json({ ok: true });

  const name = clean(data.name, LIMITS.name);
  const company = clean(data.company, LIMITS.company);
  const email = String(data.email ?? "").trim().slice(0, LIMITS.email);
  const plan = PLANS.includes(data.plan) ? data.plan : "まだ決めていない";
  const message = clean(data.message, LIMITS.message);

  if (!name) return json({ error: "お名前を入力してください。" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "メールアドレスの形式が正しくありません。" }, 400);
  }
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    return json({ error: "受付の設定が完了していません。" }, 500);
  }

  const now = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
  const body = [
    "## お問い合わせ内容",
    "",
    `| 項目 | 内容 |`,
    `|---|---|`,
    `| 受付日時 | ${now} |`,
    `| お名前 | ${name} |`,
    `| 会社名・屋号 | ${company || "（未入力）"} |`,
    `| メール | ${email.replace(/@/g, " [at] ")} |`,
    `| 気になるプラン | ${plan} |`,
    "",
    "### ご相談内容",
    "",
    message ? message.split("\n").map((l) => "> " + l).join("\n") : "（未入力）",
  ].join("\n");

  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "hp-inquiry-form",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: `【問い合わせ】${company || name} 様（${plan}）`,
      body,
      labels: ["inquiry"],
    }),
  });

  if (!res.ok) {
    console.log("GitHub API error", res.status, await res.text());
    return json({ error: "送信できませんでした。" }, 502);
  }
  return json({ ok: true });
}

export const onRequest = () => json({ error: "POSTのみ受け付けます。" }, 405);
