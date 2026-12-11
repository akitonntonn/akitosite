import { EXTRA_PAGE, EXTRA_REVISION, estimate } from "./cost.mjs";

const form = document.getElementById("site-cost");
const pages = document.getElementById("cost-pages");
const revisions = document.getElementById("cost-revisions");
const years = document.getElementById("cost-years");
const booking = document.getElementById("cost-booking");
const error = document.getElementById("cost-error");
const result = document.getElementById("cost-result");
const status = document.getElementById("cost-status");
const list = document.getElementById("cost-plans");
const yen = value => `${value.toLocaleString("ja-JP")}円`;

function readInt(input) {
  const text = input.value.trim();
  return /^\d{1,3}$/.test(text) ? Number(text) : NaN;
}

function planItem(plan, isBest) {
  const item = document.createElement("li");
  item.className = `cost-plan${isBest ? " is-best" : ""}${plan.available ? "" : " is-unavailable"}`;
  const lines = [
    `初期費用 ${yen(plan.initial)}`,
    `月額 ${yen(plan.monthly)} × ${plan.monthlyCost / plan.monthly}か月 = ${yen(plan.monthlyCost)}`,
  ];
  if (plan.extraPages) lines.push(`ページ追加 ${plan.extraPages}ページ × ${yen(EXTRA_PAGE)}〜 = ${yen(plan.pageCost)}〜`);
  if (plan.overRevisions) lines.push(`修正の超過 月${plan.overRevisions}回 × ${yen(EXTRA_REVISION)} = ${yen(plan.revisionCost)}`);
  const title = document.createElement("h3");
  title.textContent = `${plan.name}${isBest ? "（おすすめ）" : ""}`;
  const total = document.createElement("p");
  total.className = "cost-total";
  total.textContent = plan.available ? `総額 ${yen(plan.total)}` : "予約・採用フォームはプレミアムのみ";
  const detail = document.createElement("ul");
  for (const line of lines) {
    const li = document.createElement("li");
    li.textContent = line;
    detail.append(li);
  }
  item.append(title, total, detail);
  if (plan.available) {
    const link = document.createElement("a");
    link.className = isBest ? "action" : "cost-link";
    link.href = `/web/?plan=${plan.id}#contact`;
    link.dataset.costPlan = plan.id;
    link.textContent = `${plan.name}プランで相談する`;
    item.append(link);
  }
  return item;
}

function render() {
  const input = { pages: readInt(pages), revisions: readInt(revisions), years: Number(years.value), booking: booking.checked };
  const estimateResult = estimate(input);
  if (!estimateResult) {
    error.textContent = "ページ数は1〜100、修正回数は0〜30の整数で入力してください。";
    error.hidden = false;
    return null;
  }
  error.hidden = true;
  const best = estimateResult.plans.find(plan => plan.id === estimateResult.recommended);
  status.textContent = `${input.years}年間なら${best.name}プランが最も安く、総額${yen(best.total)}（税込）の目安です。`;
  list.replaceChildren(...estimateResult.plans.map(plan => planItem(plan, plan.id === best.id)));
  result.hidden = false;
  return best.id;
}

form.hidden = false;
render();
form.addEventListener("submit", event => {
  event.preventDefault();
  const plan = render();
  if (plan) {
    form.dispatchEvent(new CustomEvent("website-cost-calculated", { detail: plan }));
    status.focus();
  }
});
