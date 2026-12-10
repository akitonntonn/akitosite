import { evaluateRoll } from "./roles.mjs";

const form = document.getElementById("chinchiro-role-check");
const dice = form.querySelectorAll("select");
const result = document.getElementById("chinchiro-result");

form.addEventListener("change", () => {
  result.textContent = "出目を変えました。「役を判定」を押してください。";
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const values = Array.from(dice, select => Number(select.value));
  const role = evaluateRoll(values);
  if (!role) return;

  const name = document.createElement("strong");
  name.textContent = `${values.join("・")} → ${role.name}`;
  result.replaceChildren(name, `　${role.detail}`);
  form.dispatchEvent(new Event("chinchiro-role-checked"));
});

form.hidden = false;
