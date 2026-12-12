const {read, active, request, refresh, save} = englishMembership;
const statusLine = document.querySelector("#billingStatus");
const plans = document.querySelector("#plans");
const manage = document.querySelector("#manage");
const restore = document.querySelector("#restore");
const portal = document.querySelector("#portal");
const memberKey = document.querySelector("#memberKey");
const restoreForm = document.querySelector("#restoreForm");
const planButtons = [...plans.querySelectorAll("[data-plan]")];

let availability = {};
let busy = false;
let pendingClaim = new URLSearchParams(location.search).get("session_id");

function show(member, message){
  const subscribed = active(member);
  const enabled = Object.values(availability).some(Boolean);
  plans.hidden = subscribed || !!pendingClaim || !enabled;
  manage.hidden = !member.key;
  restore.hidden = subscribed || !!pendingClaim;
  memberKey.value = member.key || "";
  for(const button of planButtons) button.disabled = busy || !availability[button.dataset.plan];
  portal.disabled = busy;
  restoreForm.querySelector("button").disabled = busy;
  const expiry = member.until ? new Date(member.until).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"}) : "";
  statusLine.textContent = message || (subscribed
    ? `プレミアム契約中${expiry ? `（${member.cancelAtEnd ? "終了日" : "次回更新日"} ${expiry}）` : ""}`
    : enabled ? "月額・年額から選べます。" : "新規のお申し込みは準備中です。英語学習は無料で続けられます。");
}

async function action(name, data, success){
  if(busy) return;
  busy = true;
  show(read(), "Stripeとの通信中…");
  let message;
  try {
    const result = await request(name, data);
    if(result.ok) message = success(result);
    else if(result.code === 401) message = "会員キーを確認できませんでした。入力したキーをご確認ください。";
    else if(result.code === 503) message = "決済サービスの設定が完了するまでお待ちください。";
    else if(name === "claim") message = "購入をまだ確認できません。時間をおいてこの画面を再読み込みしてください。";
    else message = "手続きに失敗しました。時間をおいて再度お試しください。";
  } catch {
    message = "通信または保存に失敗しました。時間をおいて再度お試しください。";
  } finally {
    busy = false;
    show(read(), message);
  }
}

function redirectToStripe(result){
  const target = new URL(result.url);
  if(target.protocol !== "https:" || !["checkout.stripe.com", "billing.stripe.com"].includes(target.hostname)){
    throw new Error("Unexpected Stripe URL");
  }
  location.assign(target);
}

planButtons.forEach(button => button.addEventListener("click", () => {
  if(!active(read())) action("checkout", {plan: button.dataset.plan}, redirectToStripe);
}));
portal.addEventListener("click", () => action("portal", {key: read().key}, redirectToStripe));
restoreForm.addEventListener("submit", event => {
  event.preventDefault();
  const key = document.querySelector("#restoreKey").value.trim();
  action("status", {key}, result => {
    if(!result.active) return "この会員キーの有効期間は終了しています。";
    save(key, result);
    restoreForm.reset();
    return "プレミアムを復元しました。";
  });
});

(async () => {
  if(pendingClaim){
    await action("claim", {session_id: pendingClaim}, result => {
      save(result.key, result);
      const url = new URL(location.href);
      url.searchParams.delete("session_id");
      history.replaceState(null, "", url);
      pendingClaim = null;
      return "プレミアムが有効になりました。";
    });
    return;
  }
  const [config, member] = await Promise.all([
    request("availability").catch(() => null),
    refresh(true),
  ]);
  availability = config?.plans || {};
  show(member);
})();
