import { getPlan } from "./plans.mjs";

const form = document.getElementById("game-plan");
const group = document.getElementById("plan-players");
const duration = document.getElementById("plan-minutes");
const status = document.getElementById("plan-status");
const stepList = document.getElementById("plan-steps");

function createStep({ start, end, title, instructions, link }) {
  const item = document.createElement("li");
  const heading = document.createElement("p");
  const range = document.createElement("strong");
  range.textContent = `${start}〜${end}分`;
  heading.append(range, " ", title);
  const detail = document.createElement("p");
  detail.textContent = instructions;
  item.append(heading, detail);
  if (link) {
    const anchor = document.createElement("a");
    anchor.href = link.href;
    anchor.textContent = link.label;
    item.append(anchor);
  }
  return item;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const minutes = Number(duration.value);
  const steps = getPlan(group.value, minutes);
  if (!steps) return;

  stepList.replaceChildren(...steps.map(createStep));
  status.textContent = `${group.selectedOptions[0].textContent}で${minutes}分の進行プラン`;
  form.dispatchEvent(new CustomEvent("game-plan-generated", {
    detail: { group: group.value, minutes },
  }));
});

form.hidden = false;
