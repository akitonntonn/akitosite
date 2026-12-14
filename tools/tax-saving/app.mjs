import { simulate } from "./tax.mjs";

const form = document.getElementById("tax-saving");
const $ = id => document.getElementById(id);
const error = $("tx-error");
const result = $("tx-result");
const status = $("tx-status");
const list = $("tx-cards");
const yen = value => `${value.toLocaleString("ja-JP")}円`;
const SOCIAL_RATE = 0.15;

function readInt(id, { optional = false } = {}) {
  const text = $(id).value.trim().replace(/[,，円]/g, "");
  if (text === "") return optional ? null : NaN;
  return /^\d{1,10}$/.test(text) ? Number(text) : NaN;
}

const work = () => form.querySelector('input[name="tx-work"]:checked').value;

function syncWork() {
  const freelance = work() === "freelance";
  for (const el of form.querySelectorAll("[data-for]")) el.hidden = el.dataset.for !== work();
  $("tx-amount-label").textContent = freelance ? "所得（売上−経費、青色申告の控除前）" : "年収（額面）";
  $("tx-social-hint").textContent = freelance
    ? "国民年金と国民健康保険の1年分の合計"
    : "空欄なら年収の15%で概算。源泉徴収票の「社会保険料等の金額」があれば入れてください";
}

function card(title, big, lines, tone) {
  const item = document.createElement("li");
  item.className = `tx-card${tone ? ` is-${tone}` : ""}`;
  const h = document.createElement("h3");
  h.textContent = title;
  const p = document.createElement("p");
  p.className = "tx-big";
  p.textContent = big;
  const ul = document.createElement("ul");
  for (const line of lines) {
    const li = document.createElement("li");
    li.textContent = line;
    ul.append(li);
  }
  item.append(h, p, ul);
  return item;
}

const NOTES = {
  ideco: d => `掛金 年${yen(d)} がまるごと所得控除。原則60歳まで引き出せません`,
  kyosai: d => `掛金 年${yen(d)} がまるごと所得控除`,
  medical: d => `控除額 ${yen(d)}。確定申告が必要です`,
  blue65: d => `所得から ${yen(d)} を差し引き。複式簿記と期限内のe-Taxなどが条件`,
};

function render() {
  const freelance = work() === "freelance";
  const amount = readInt("tx-amount");
  let social = readInt("tx-social", { optional: !freelance });
  const estimated = social === null;
  if (estimated) social = Number.isFinite(amount) ? Math.round(amount * SOCIAL_RATE) : NaN;
  const input = {
    work: work(),
    amount,
    social,
    other: readInt("tx-other", { optional: true }) ?? 0,
    ideco: readInt("tx-ideco", { optional: true }) ?? 0,
    kyosai: freelance ? readInt("tx-kyosai", { optional: true }) ?? 0 : 0,
    medical: readInt("tx-medical", { optional: true }) ?? 0,
    blue: freelance ? $("tx-blue").value : "white",
  };
  const r = Object.values(input).some(Number.isNaN) ? null : simulate(input);
  if (!r) {
    error.textContent = freelance
      ? "所得と社会保険料を整数で入れてください。iDeCoは月75,000円まで、小規模企業共済は月70,000円までです。"
      : "年収を整数で入れてください。iDeCoは月75,000円までです。";
    error.hidden = false;
    return false;
  }
  error.hidden = true;
  status.textContent = `今の税金の目安は年${yen(r.now.total)}（所得税${yen(r.now.income)}・住民税${yen(r.now.resident)}）。`
    + (r.all.saving > 0 ? `下の対策をすべて行うと、年${yen(r.all.saving)}減る見込みです。` : "");
  const cards = r.measures.map(m => card(m.label, m.saving > 0 ? `年 −${yen(m.saving)}` : "減税なし",
    [`所得税 −${yen(m.income)}・住民税 −${yen(m.resident)}`, NOTES[m.id](m.note)], m.saving > 0 ? "gain" : ""));
  if (r.measures.length > 1) {
    cards.push(card("全部やった場合", `年 −${yen(r.all.saving)}`,
      [`税金 ${yen(r.now.total)} → ${yen(r.all.total)}`, "所得税率が下がる場合があるため、個別の合計とは一致しません"], "gain"));
  }
  cards.push(card("ふるさと納税の上限の目安", r.furusato ? `${yen(r.furusato)}まで` : "控除なし", r.furusato ? [
    "この額までなら自己負担2,000円で、残りは税金から差し引かれます",
    r.all.saving > 0 ? `上の対策をした後は ${yen(r.furusatoAfter)} まで` : "寄付はその年の12月31日までの分が対象",
  ] : ["住民税がかからない場合、控除は受けられません"], "furusato"));
  if (estimated) cards.push(card("社会保険料を概算しました", yen(social), ["年収の15%で計算。実際の金額を入れると正確になります"]));
  list.replaceChildren(...cards);
  result.hidden = false;
  return true;
}

form.hidden = false;
for (const radio of form.querySelectorAll('input[name="tx-work"]')) radio.addEventListener("change", syncWork);
syncWork();
render();
form.addEventListener("submit", event => {
  event.preventDefault();
  if (render()) {
    form.dispatchEvent(new CustomEvent("tax-saving-calculated", { detail: work() }));
    status.focus();
  }
});
