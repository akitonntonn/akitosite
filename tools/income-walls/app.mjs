import { checkWalls } from "./walls.mjs";

const form = document.getElementById("income-walls");
const $ = id => document.getElementById(id);
const yen = value => `${value.toLocaleString("ja-JP")}円`;
const man = value => `${(value / 10_000).toLocaleString("ja-JP")}万円`;
const role = () => form.querySelector('input[name="iw-role"]:checked').value;

function sync() {
  $("iw-age-wrap").hidden = role() !== "child";
}

function card(title, big, text, tone) {
  const li = document.createElement("li");
  li.className = `tx-card${tone ? ` is-${tone}` : ""}`;
  const h = document.createElement("h3");
  h.textContent = title;
  const p = document.createElement("p");
  p.className = "tx-big";
  p.textContent = big;
  const d = document.createElement("p");
  d.textContent = text;
  li.append(h, p, d);
  return li;
}

function render() {
  const text = $("iw-pay").value.trim().replace(/[,，円]/g, "");
  const r = /^\d{1,9}$/.test(text) ? checkWalls({
    pay: Number(text),
    role: role(),
    age1922: role() === "child" && $("iw-age").checked,
    student: $("iw-student").checked,
    weekly20: $("iw-weekly").checked,
    large: $("iw-large").checked,
  }) : null;
  if (!r) {
    $("iw-error").hidden = false;
    return false;
  }
  $("iw-error").hidden = true;
  const next = r.walls.filter(w => !w.over).sort((a, b) => a.limit - b.limit)[0];
  $("iw-status").textContent = next
    ? `次の壁は「${next.label}」（${man(next.limit)}）。あと${yen(next.rest)}です。`
    : "ここで確認する壁はすべて超えています。";
  const cards = [...r.walls].sort((a, b) => a.limit - b.limit).map(w =>
    card(`${man(w.limit)}：${w.label}`, w.over ? "超えています" : `あと ${yen(w.rest)}`, w.detail, w.over ? "loss" : "gain"));
  if (role() !== "self") {
    const who = role() === "child" ? "親" : "配偶者";
    cards.push(card(`${who}が受けられる所得税の控除`, r.deduction ? man(r.deduction) : "なし",
      r.deduction ? `あなたの給与所得は${yen(r.income)}。${who}の所得から${man(r.deduction)}が差し引かれます${role() === "spouse" ? "（配偶者の合計所得が900万円以下の場合）" : ""}。`
        : `${who}の所得税の扶養・配偶者の控除は受けられません。`, "furusato"));
  }
  cards.push(card("勤め先の社会保険", r.shaho.joinNow ? "加入の対象" : "原則対象外", r.shaho.text));
  $("iw-cards").replaceChildren(...cards);
  $("iw-result").hidden = false;
  return true;
}

form.hidden = false;
for (const radio of form.querySelectorAll('input[name="iw-role"]')) radio.addEventListener("change", sync);
sync();
render();
form.addEventListener("submit", event => {
  event.preventDefault();
  if (render()) {
    form.dispatchEvent(new CustomEvent("income-walls-checked", { detail: role() }));
    $("iw-status").focus();
  }
});
