import { takeHome } from "./takehome.mjs";

const form = document.getElementById("take-home");
const $ = id => document.getElementById(id);
const yen = value => `${value.toLocaleString("ja-JP")}円`;

function card(title, big, lines, tone) {
  const li = document.createElement("li");
  li.className = `tx-card${tone ? ` is-${tone}` : ""}`;
  const h = document.createElement("h3");
  h.textContent = title;
  const p = document.createElement("p");
  p.className = "tx-big";
  p.textContent = big;
  const ul = document.createElement("ul");
  for (const line of lines) {
    const item = document.createElement("li");
    item.textContent = line;
    ul.append(item);
  }
  li.append(h, p, ul);
  return li;
}

function render() {
  const payText = $("th-pay").value.trim().replace(/[,，円]/g, "");
  const rateText = $("th-rate").value.trim();
  const r = /^\d{1,9}$/.test(payText) && /^\d{1,2}(\.\d{1,2})?$/.test(rateText)
    ? takeHome({ pay: Number(payText), age40: $("th-age").checked, healthRate: Number(rateText) }) : null;
  if (!r) {
    $("th-error").hidden = false;
    return false;
  }
  $("th-error").hidden = true;
  $("th-status").textContent = `手取りは年${yen(r.net)}、月にすると約${yen(r.monthly)}です（手取り率${r.ratio}%）。`;
  $("th-cards").replaceChildren(
    card("手取り", `年 ${yen(r.net)}`, [`月あたり ${yen(r.monthly)}`, `額面 ${yen(r.pay)} の ${r.ratio}%`], "gain"),
    card("社会保険料", `年 ${yen(r.socialTotal)}`, [
      `健康保険${$("th-age").checked ? "・介護保険" : ""} ${yen(r.social.health)}`,
      `厚生年金 ${yen(r.social.pension)}`,
      `子ども・子育て支援金 ${yen(r.social.childSupport)}`,
      `雇用保険 ${yen(r.social.employment)}`,
    ]),
    card("税金", `年 ${yen(r.incomeTax + r.resident)}`, [
      `所得税（復興特別所得税を含む） ${yen(r.incomeTax)}`,
      `住民税 ${yen(r.resident)}`,
    ], "furusato"),
  );
  $("th-result").hidden = false;
  return true;
}

form.hidden = false;
render();
form.addEventListener("submit", event => {
  event.preventDefault();
  if (render()) {
    form.dispatchEvent(new CustomEvent("take-home-calculated"));
    $("th-status").focus();
  }
});
