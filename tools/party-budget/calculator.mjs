import { calculateBudget } from "./budget.mjs";
import { handoffHash } from "../split-bill/handoff.mjs";

const form = document.getElementById("party-budget");
const guests = document.getElementById("budget-guests");
const absent = document.getElementById("budget-absent");
const cancellation = document.getElementById("budget-cancellation");
const cancellationField = document.getElementById("budget-cancellation-field");
const cards = document.getElementById("budget-options");
const result = document.getElementById("budget-result");
const status = document.getElementById("budget-status");
const copyStatus = document.getElementById("budget-copy-status");
const fallback = document.getElementById("budget-copy-fallback");
const shareText = document.getElementById("budget-copy-text");
const format = new Intl.NumberFormat("ja-JP");
const yen = amount => `${format.format(amount)}円`;
let note = "";

function createPlan({ title, payers, total, fee, remainder }) {
  const card = document.createElement("li");
  const heading = document.createElement("h3");
  heading.textContent = title;
  const details = document.createElement("dl");
  for (const [label, value] of [["支払う人数", `${payers}人`], ["全体予算", yen(total)], ["1人の会費", yen(fee)], ["集金の余り", yen(remainder)]]) {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    details.append(term, description);
  }
  card.append(heading, details);
  const hash = handoffHash({ people: payers, total });
  if (hash) {
    const link = document.createElement("a");
    link.className = "budget-handoff";
    link.href = `/tools/split-bill/${hash}`;
    link.dataset.budgetHandoff = "split_bill";
    link.textContent = "この人数と予算で割り勘する";
    card.append(link);
  }
  return card;
}

function updateAbsenceFields() {
  const planned = guests.valueAsNumber;
  absent.max = Number.isInteger(planned) && planned >= 2 ? planned - 1 : Number(guests.max) - 1;
  const compare = absent.valueAsNumber > 0;
  cancellationField.hidden = !compare;
  cancellation.disabled = !compare;
}

function clearCopy() {
  fallback.hidden = true;
  shareText.value = "";
  copyStatus.textContent = "";
}

form.addEventListener("input", () => {
  updateAbsenceFields();
  if (!result.hidden) status.textContent = "入力が変わりました。もう一度計算してください。";
  result.hidden = true;
  note = "";
  clearCopy();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const missed = absent.valueAsNumber || 0;
  const plans = calculateBudget({
    guests: guests.valueAsNumber,
    course: document.getElementById("budget-course").valueAsNumber,
    extras: document.getElementById("budget-extras").valueAsNumber || 0,
    absent: missed,
    cancellationFee: missed ? cancellation.valueAsNumber || 0 : 0,
    unit: Number(document.getElementById("budget-unit").value),
  });
  if (!plans) return;

  cards.replaceChildren(...plans.map(createPlan));
  const lines = plans.map(({ title, payers, total, fee, remainder }) =>
    `${title}（${payers}人）　会費 ${yen(fee)}／予算 ${yen(total)}／余り ${yen(remainder)}`
  );
  note = ["【飲み会の会費案】", ...lines].join("\n");
  status.textContent = lines.join("。");
  result.hidden = false;
  clearCopy();
  form.dispatchEvent(new CustomEvent("party-budget-calculated", { detail: missed ? "absence" : "base" }));
});

document.getElementById("budget-copy").addEventListener("click", async () => {
  const text = note;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (text !== note) return;
    clearCopy();
    copyStatus.textContent = "会費案をコピーしました。";
  } catch {
    if (text !== note) return;
    shareText.value = text;
    fallback.hidden = false;
    shareText.focus();
    shareText.select();
    copyStatus.textContent = "選択された会費案をコピーしてください。";
  }
});

updateAbsenceFields();
form.hidden = false;
