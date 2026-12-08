import { calculateDrinkCost } from "./calculation.mjs";

const form = document.querySelector("#calculator");
const scenarios = document.querySelector("#scenarios");
const template = document.querySelector("#scenario");
const compare = document.querySelector("#compare");
const results = document.querySelector("#results");
const resultValues = document.querySelector("#result-values");
const validation = document.querySelector("#validation");
const decimal = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 2 });
const example = { price: 2400, volume: 700, pour: 30, loss: 0, extra: 30, sale: 800, target: 20 };

const read = (fieldset) =>
  Object.fromEntries(Array.from(fieldset.querySelectorAll("input"), input => [input.name, input.valueAsNumber]));

function addScenario(label, values) {
  const fieldset = template.content.firstElementChild.cloneNode(true);
  fieldset.querySelector("legend").textContent = label;
  for (const input of fieldset.querySelectorAll("input")) {
    input.value = Number.isFinite(values[input.name]) ? values[input.name] : "";
  }
  scenarios.append(fieldset);
  return fieldset;
}

function record(event, detail = {}) {
  if (typeof window.gtag === "function") {
    window.gtag("event", event, { service_id: "drink_cost", ...detail });
  }
}

function render(label, rows) {
  const section = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = label;
  const list = document.createElement("dl");
  for (const [name, value] of rows) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const amount = document.createElement("dd");
    term.textContent = name;
    amount.textContent = value;
    row.append(term, amount);
    list.append(row);
  }
  section.append(heading, list);
  resultValues.append(section);
}

function clearResults() {
  results.hidden = true;
  validation.textContent = "";
}

const first = addScenario("条件A", example);
let second;
form.hidden = false;
form.addEventListener("input", clearResults);
compare.addEventListener("click", () => {
  if (second) {
    second.remove();
    second = undefined;
  } else {
    second = addScenario("条件B", read(first));
    second.querySelector("input").focus();
  }
  compare.textContent = second ? "比較条件を外す" : "比較する条件を追加";
  compare.setAttribute("aria-expanded", String(Boolean(second)));
  clearResults();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  clearResults();
  const inputs = second ? [first, second] : [first];
  const costs = inputs.map(fieldset => calculateDrinkCost(read(fieldset)));
  const invalid = costs.indexOf(null);
  if (invalid !== -1) {
    validation.textContent = `条件${invalid === 0 ? "A" : "B"}の1杯の使用量は、ロスを引いた容量以下にしてください。`;
    inputs[invalid].querySelector('[name="pour"]').focus();
    return;
  }

  resultValues.replaceChildren();
  costs.forEach((cost, index) => {
    render(index === 0 ? "条件A" : "条件B", [
      ["1杯の原価", `${decimal.format(cost.servingCost)}円`],
      ["現在の原価率", `${decimal.format(cost.costRate)}%`],
      ["目標原価率に合わせた売価", `${decimal.format(cost.targetPrice)}円`],
    ]);
  });
  if (second) {
    const diff = costs[1].servingCost - costs[0].servingCost;
    render("条件B − 条件A", [["1杯の原価の差", `${diff >= 0.005 ? "+" : ""}${decimal.format(Math.abs(diff) < 0.005 ? 0 : diff)}円`]]);
  }
  results.hidden = false;
  results.focus();
  record("service_use", { mode: second ? "compare" : "single" });
});

document.querySelector('[data-share="x"]').addEventListener("click", () => {
  record("share_click", { method: "x", content_type: "tool", item_id: "drink_cost" });
});
