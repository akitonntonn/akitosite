import { MAX_NAME_LENGTH, MAX_PARTICIPANTS, MAX_TEAMS, readNames, splitTeams } from "./teams.mjs";

const form = document.getElementById("team-split");
const numberMode = document.getElementById("team-number-mode");
const nameMode = document.getElementById("team-name-mode");
const countField = document.getElementById("team-number-field");
const nameField = document.getElementById("team-name-field");
const count = document.getElementById("team-people");
const names = document.getElementById("team-names");
const teamCount = document.getElementById("team-count");
const nameCount = document.getElementById("team-name-count");
const error = document.getElementById("team-error");
const result = document.getElementById("team-result");
const status = document.getElementById("team-status");
const list = document.getElementById("team-list");
const copy = document.getElementById("team-copy");
const copyStatus = document.getElementById("team-copy-status");
const fallback = document.getElementById("team-copy-fallback");
const copyText = document.getElementById("team-copy-text");

let note = "";
count.max = MAX_PARTICIPANTS;
teamCount.max = MAX_TEAMS;

function setMode() {
  countField.hidden = !numberMode.checked;
  count.disabled = !numberMode.checked;
  nameField.hidden = !nameMode.checked;
  names.disabled = !nameMode.checked;
}

function clearResult() {
  if (!result.hidden) status.textContent = "入力を変更しました。もう一度チーム分けしてください。";
  result.hidden = true;
  fallback.hidden = true;
  copyStatus.textContent = "";
  copyText.value = "";
  note = "";
  list.replaceChildren();
}

function showError(message, field) {
  error.textContent = message;
  field.setAttribute("aria-invalid", "true");
  field.focus();
}

function createTeam(members, index) {
  const card = document.createElement("li");
  const name = document.createElement("h3");
  const roster = document.createElement("ul");
  name.textContent = `チーム${index + 1}（${members.length}人）`;
  for (const member of members) {
    const item = document.createElement("li");
    item.textContent = member;
    roster.append(item);
  }
  card.append(name, roster);
  return card;
}

form.addEventListener("input", () => {
  setMode();
  if (nameMode.checked) nameCount.textContent = `${readNames(names.value).length}人`;
  error.textContent = "";
  names.removeAttribute("aria-invalid");
  teamCount.removeAttribute("aria-invalid");
  clearResult();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const participants = nameMode.checked
    ? readNames(names.value)
    : Array.from({ length: count.valueAsNumber }, (_, index) => `${index + 1}番`);

  if (nameMode.checked) {
    if (participants.length < 2 || participants.length > MAX_PARTICIPANTS) {
      showError("参加者を2〜120人の範囲で入力してください。", names);
      return;
    }
    if (participants.some(name => [...name].length > MAX_NAME_LENGTH)) {
      showError("1人の呼び名は60文字以内で入力してください。", names);
      return;
    }
    if (new Set(participants.map(name => name.normalize("NFC"))).size !== participants.length) {
      showError("同じ呼び名があるときは、番号などを付けて区別してください。", names);
      return;
    }
  }

  const groups = splitTeams(participants, teamCount.valueAsNumber);
  if (!groups) {
    showError("チーム数を参加人数以下にしてください。", teamCount);
    return;
  }

  const summary = `${participants.length}人を${groups.length}チームに分けました。`;
  list.replaceChildren(...groups.map(createTeam));
  note = [`【チーム分け】`, ...groups.map((members, index) =>
    `チーム${index + 1}（${members.length}人）：${members.join("、")}`
  )].join("\n");
  result.hidden = false;
  fallback.hidden = true;
  copyStatus.textContent = "";
  copyText.value = "";
  status.textContent = summary;
  form.dispatchEvent(new CustomEvent("teams-generated", { detail: nameMode.checked ? "names" : "numbers" }));
});

document.getElementById("team-reshuffle").addEventListener("click", () => form.requestSubmit());

copy.addEventListener("click", async () => {
  const text = note;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (text !== note) return;
    fallback.hidden = true;
    copyText.value = "";
    copyStatus.textContent = "チーム分けの結果をコピーしました。";
  } catch {
    if (text !== note) return;
    copyText.value = text;
    fallback.hidden = false;
    copyText.focus();
    copyText.select();
    copyStatus.textContent = "選択された結果をコピーしてください。";
  }
});

setMode();
form.hidden = false;
