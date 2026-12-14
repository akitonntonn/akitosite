import { judge } from "./check.mjs";

const form = document.getElementById("tax-return-check");
const $ = id => document.getElementById(id);
const work = () => form.querySelector('input[name="trc-work"]:checked').value;

function sync() {
  for (const el of form.querySelectorAll("[data-works]")) {
    const show = el.dataset.works.split(" ").includes(work());
    el.hidden = !show;
    if (!show) el.querySelector("input").checked = false;
  }
}

const OK_REASON = {
  employee: "会社の年末調整で、1年分の所得税がすでに精算されています。",
  freelance: "所得税がかからない所得なら、確定申告の義務はありません。",
  pension: "公的年金などが400万円以下で、ほかの所得が20万円以下なら、確定申告は必要ありません。",
  retired: "",
};

const HEAD = {
  required: ["確定申告が必要です", "loss"],
  refund: ["確定申告の義務はありませんが、すると税金が戻る可能性があります", "gain"],
  none: ["確定申告は必要なさそうです", ""],
};

function list(title, items, tone) {
  const li = document.createElement("li");
  li.className = `tx-card${tone ? ` is-${tone}` : ""}`;
  const h = document.createElement("h3");
  h.textContent = title;
  const ul = document.createElement("ul");
  for (const text of items) {
    const item = document.createElement("li");
    item.textContent = text;
    ul.append(item);
  }
  li.append(h, ul);
  return li;
}

function render() {
  const answers = { work: work() };
  for (const box of form.querySelectorAll('input[type="checkbox"]')) answers[box.name] = box.checked;
  const r = judge(answers);
  const [head] = HEAD[r.status];
  $("trc-status").textContent = head;
  const cards = [];
  if (r.required.length) cards.push(list("申告が必要な理由", r.required, "loss"));
  if (r.refunds.length) cards.push(list("税金が戻る可能性があるもの", r.refunds, "gain"));
  if (r.notes.length) cards.push(list("あわせて確認", r.notes, "furusato"));
  if (!cards.length) cards.push(list("このままで大丈夫な理由", [OK_REASON[answers.work]]));
  $("trc-cards").replaceChildren(...cards);
  $("trc-result").hidden = false;
  return r.status;
}

form.hidden = false;
for (const radio of form.querySelectorAll('input[name="trc-work"]')) radio.addEventListener("change", sync);
sync();
form.addEventListener("submit", event => {
  event.preventDefault();
  const status = render();
  form.dispatchEvent(new CustomEvent("tax-return-checked", { detail: status }));
  $("trc-status").focus();
});
