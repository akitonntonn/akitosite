import { MAX_PEOPLE, MAX_TOTAL, splitBill } from "./split.mjs";
import { readHandoff } from "./handoff.mjs";

const form = document.getElementById("split-bill");
const total = document.getElementById("bill-total");
const people = document.getElementById("bill-people");
const separate = document.getElementById("bill-separate");
const drinkFields = document.getElementById("bill-drink-fields");
const drinks = document.getElementById("bill-drinks");
const drinkPeople = document.getElementById("bill-drink-people");
const result = document.getElementById("bill-result");
const amounts = document.getElementById("bill-amounts");
const announcement = document.getElementById("bill-announcement");
const copy = document.getElementById("bill-copy");
const copyStatus = document.getElementById("bill-copy-status");
const fallback = document.getElementById("bill-copy-fallback");
const share = document.getElementById("bill-copy-text");
const formatNumber = new Intl.NumberFormat("ja-JP");
const yen = amount => `${formatNumber.format(amount)}円`;

let note = "";

total.max = MAX_TOTAL;
people.max = MAX_PEOPLE;

function clearResult() {
  if (!result.hidden) announcement.textContent = "入力が変わりました。もう一度計算してください。";
  result.hidden = true;
  fallback.hidden = true;
  copyStatus.textContent = "";
  note = "";
}

function updateFields() {
  drinkFields.hidden = !separate.checked;
  drinkFields.disabled = !separate.checked;
  drinks.max = total.valueAsNumber > 0 ? total.valueAsNumber : MAX_TOTAL;
  drinkPeople.max = people.valueAsNumber >= 2 ? people.valueAsNumber - 1 : MAX_PEOPLE - 1;
}

form.addEventListener("input", () => {
  updateFields();
  clearResult();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const mode = separate.checked ? "drinks_separate" : "equal";
  const groups = splitBill({
    total: total.valueAsNumber,
    people: people.valueAsNumber,
    drinks: separate.checked ? drinks.valueAsNumber : 0,
    drinkPeople: separate.checked ? drinkPeople.valueAsNumber : 0,
  });
  if (!groups) return;

  const lines = groups.map(({ label, amounts: rows }) => {
    const summary = rows.map(({ count, amount }) => `${yen(amount)} × ${count}人`).join("、");
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    heading.textContent = label;
    item.append(heading, document.createTextNode(summary));
    return { item, text: `${label}　${summary}` };
  });

  const grandTotal = yen(total.valueAsNumber);
  const bill = `会計合計 ${grandTotal}（${people.valueAsNumber}人）`;
  note = ["【割り勘の内訳】", ...lines.map(line => line.text), bill].join("\n");
  amounts.replaceChildren(...lines.map(line => line.item));
  document.getElementById("bill-result-total").textContent = bill;
  result.hidden = false;
  fallback.hidden = true;
  copyStatus.textContent = "";
  announcement.textContent = `${bill}。${lines.map(line => line.text).join("。")}。`;
  form.dispatchEvent(new CustomEvent("split-bill-calculated", { detail: mode }));
});

copy.addEventListener("click", async () => {
  const text = note;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (note === text) {
      fallback.hidden = true;
      copyStatus.textContent = "内訳をコピーしました。";
    }
  } catch {
    if (note !== text) return;
    share.value = text;
    fallback.hidden = false;
    share.focus();
    share.select();
    copyStatus.textContent = "選択された内訳をコピーしてください。";
  }
});

const handoff = readHandoff(window.location.hash);
if (handoff) {
  people.value = String(handoff.people);
  total.value = String(handoff.total);
  const handoffNote = document.getElementById("bill-handoff-note");
  handoffNote.textContent = `飲み会予算計算機から${handoff.people}人・予算${yen(handoff.total)}を入力しました。レシートの合計に直してから計算してください。`;
  handoffNote.hidden = false;
}
if (window.location.hash.includes("people=") || window.location.hash.includes("total=")) {
  history.replaceState(null, "", window.location.pathname + window.location.search);
}

updateFields();
form.hidden = false;
