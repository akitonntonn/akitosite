import {
  DEFAULT_ITEMS,
  FREQUENCIES,
  MAX_ITEMS,
  PRESET_ITEMS,
  resolveHourlyWage,
  simulateLifeCost,
} from "./life-cost.mjs";

const STORAGE_KEY = "akitosite_life_cost_v1";
const TOOL_URL = "https://akitosite.com/tools/life-cost/";

const app = document.getElementById("life-cost-app");
const wageModeInputs = Array.from(document.querySelectorAll('input[name="wage-mode"]'));
const hourlyField = document.getElementById("hourly-field");
const monthlyIncomeField = document.getElementById("monthly-income-field");
const monthlyHoursField = document.getElementById("monthly-hours-field");
const inputHourly = document.getElementById("input-hourly");
const inputMonthlyIncome = document.getElementById("input-monthly-income");
const inputMonthlyHours = document.getElementById("input-monthly-hours");
const selectYears = document.getElementById("select-years");
const selectRate = document.getElementById("select-rate");
const effectiveWageBadge = document.getElementById("effective-wage-badge");
const wageError = document.getElementById("wage-error");

const presetChips = document.getElementById("preset-chips");
const addForm = document.getElementById("add-expense-form");
const newName = document.getElementById("new-name");
const newAmount = document.getElementById("new-amount");
const newFreq = document.getElementById("new-freq");
const addError = document.getElementById("add-error");
const resetBtn = document.getElementById("reset-defaults");

const expenseList = document.getElementById("expense-list");
const itemCount = document.getElementById("item-count");
const emptyNote = document.getElementById("empty-list-note");

const kpiHours = document.getElementById("kpi-hours");
const kpiDays = document.getElementById("kpi-days");
const kpiAnnual = document.getElementById("kpi-annual");
const kpiMonthly = document.getElementById("kpi-monthly");
const kpiFvLabel = document.getElementById("kpi-fv-label");
const kpiFv = document.getElementById("kpi-fv");
const kpiFvSub = document.getElementById("kpi-fv-sub");

const savingsBanner = document.getElementById("savings-banner");
const savingsMain = document.getElementById("savings-main");
const savingsSub = document.getElementById("savings-sub");
const insightText = document.getElementById("insight-text");
const breakdownList = document.getElementById("breakdown-list");

const copyBtn = document.getElementById("copy-result");
const shareX = document.getElementById("share-x");
const copyStatus = document.getElementById("copy-status");
const copyFallback = document.getElementById("copy-fallback");
const copyFallbackText = document.getElementById("copy-fallback-text");

const numFormat = new Intl.NumberFormat("ja-JP");
const yen = value => `${numFormat.format(value)}円`;
const formatDuration = ({ hours, minutes }) => `${numFormat.format(hours)}時間${minutes}分`;

let state = loadState();
let lastSummaryText = "";
let analyticsRecorded = false;

function cloneDefaults() {
  return DEFAULT_ITEMS.map(item => ({ ...item }));
}

function loadState() {
  const fallback = {
    wageMode: "hourly",
    hourlyWage: 1500,
    monthlyIncome: 250000,
    monthlyHours: 160,
    years: 10,
    annualRatePercent: 5,
    items: cloneDefaults(),
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return fallback;
    return {
      wageMode: parsed.wageMode === "monthly" ? "monthly" : "hourly",
      hourlyWage: Number(parsed.hourlyWage) || 1500,
      monthlyIncome: Number(parsed.monthlyIncome) || 250000,
      monthlyHours: Number(parsed.monthlyHours) || 160,
      years: [5, 10, 20, 30].includes(Number(parsed.years)) ? Number(parsed.years) : 10,
      annualRatePercent: [0, 3, 5, 7].includes(Number(parsed.annualRatePercent)) ? Number(parsed.annualRatePercent) : 5,
      items: parsed.items
        .filter(item => item && typeof item.name === "string" && Number.isInteger(item.amount) && FREQUENCIES[item.frequency])
        .slice(0, MAX_ITEMS)
        .map(item => ({
          id: String(item.id || `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`),
          name: item.name.slice(0, 40),
          amount: item.amount,
          frequency: item.frequency,
          enabled: item.enabled !== false,
        })),
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function syncWageControls() {
  const isMonthly = state.wageMode === "monthly";
  for (const radio of wageModeInputs) {
    radio.checked = radio.value === state.wageMode;
  }
  hourlyField.hidden = isMonthly;
  inputHourly.disabled = isMonthly;

  monthlyIncomeField.hidden = !isMonthly;
  inputMonthlyIncome.disabled = !isMonthly;
  monthlyHoursField.hidden = !isMonthly;
  inputMonthlyHours.disabled = !isMonthly;

  inputHourly.value = String(state.hourlyWage);
  inputMonthlyIncome.value = String(state.monthlyIncome);
  inputMonthlyHours.value = String(state.monthlyHours);
  selectYears.value = String(state.years);
  selectRate.value = String(state.annualRatePercent);
}

function renderPresets() {
  const buttons = PRESET_ITEMS.map(preset => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip-btn";
    button.textContent = `+ ${preset.name} (${yen(preset.amount)}/${FREQUENCIES[preset.frequency].label})`;
    button.addEventListener("click", () => {
      addItem({
        name: preset.name,
        amount: preset.amount,
        frequency: preset.frequency,
      });
    });
    return button;
  });
  presetChips.replaceChildren(...buttons);
}

function addItem({ name, amount, frequency }) {
  addError.hidden = true;
  if (state.items.length >= MAX_ITEMS) {
    addError.textContent = `登録できるのは最大${MAX_ITEMS}件までです。不要な項目を削除してください。`;
    addError.hidden = false;
    return false;
  }
  state.items.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    name: name.trim().slice(0, 40),
    amount,
    frequency,
    enabled: true,
  });
  saveState();
  renderAll();
  dispatchCalculated("add_item");
  return true;
}

function dispatchCalculated(action) {
  if (!analyticsRecorded || action === "add_item") {
    analyticsRecorded = true;
    app.dispatchEvent(new CustomEvent("life-cost-calculated", { detail: state.wageMode }));
  }
}

function buildInsight(sim) {
  if (sim.breakdown.length === 0) {
    return "出費を追加すると、一番人生時間を消費している項目と将来の差額がここに表示されます。";
  }
  const top = sim.breakdown[0];
  if (sim.active.annual === 0 && sim.hasCutItems) {
    return `すべて見直し対象にしました！年間 ${formatDuration(sim.saved.duration)}（${yen(sim.saved.annual)}）の自由が生まれます。`;
  }
  const weeks = (sim.active.duration.workDays / 5).toFixed(1);
  return `一番時間を使っているのは「${top.name}」（年 ${formatDuration(top.duration)}）。いま継続中の出費だけで、1年のうち約${weeks}週間分（週5日労働換算）を働いて払っています。`;
}

function renderExpenseList(hourlyWage) {
  itemCount.textContent = `${state.items.length}件`;
  emptyNote.hidden = state.items.length > 0;

  const nodes = state.items.map(item => {
    const li = document.createElement("li");
    li.className = item.enabled ? "expense-item" : "expense-item is-cut";

    const toggleLabel = document.createElement("label");
    toggleLabel.className = "expense-toggle";
    toggleLabel.title = item.enabled ? "見直す（オフにする）" : "続ける（オンにする）";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.enabled;
    checkbox.setAttribute("aria-label", `${item.name}を続ける`);
    checkbox.addEventListener("change", () => {
      item.enabled = checkbox.checked;
      saveState();
      renderAll();
      dispatchCalculated("toggle");
    });
    toggleLabel.append(checkbox);

    const meta = document.createElement("div");
    meta.className = "expense-meta";

    const nameRow = document.createElement("div");
    nameRow.className = "expense-name-row";
    const nameSpan = document.createElement("span");
    nameSpan.className = "expense-name";
    nameSpan.textContent = item.name;
    nameRow.append(nameSpan);

    if (!item.enabled) {
      const cutBadge = document.createElement("span");
      cutBadge.className = "cut-badge";
      cutBadge.textContent = "見直し中";
      nameRow.append(cutBadge);
    }

    const annual = item.amount * FREQUENCIES[item.frequency].perYear;
    const detail = document.createElement("div");
    detail.className = "expense-detail";
    detail.textContent = `${yen(item.amount)} × ${FREQUENCIES[item.frequency].label} ＝ 年 ${yen(annual)}`;
    meta.append(nameRow, detail);

    const hoursDiv = document.createElement("div");
    hoursDiv.className = "expense-hours";
    if (hourlyWage) {
      const hrs = annual / hourlyWage;
      const minsTotal = Math.round(hrs * 60);
      hoursDiv.textContent = `年 ${numFormat.format(Math.floor(minsTotal / 60))}時間${minsTotal % 60}分`;
    } else {
      hoursDiv.textContent = "—";
    }

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("aria-label", `${item.name}を削除`);
    removeBtn.addEventListener("click", () => {
      state.items = state.items.filter(entry => entry.id !== item.id);
      saveState();
      renderAll();
    });

    li.append(toggleLabel, meta, hoursDiv, removeBtn);
    return li;
  });

  expenseList.replaceChildren(...nodes);
}

function renderResults(sim) {
  kpiHours.textContent = formatDuration(sim.active.duration);
  kpiDays.textContent = `8時間労働で ${sim.active.duration.workDays}日分`;
  kpiAnnual.textContent = yen(sim.active.annual);
  kpiMonthly.textContent = `月平均 ${yen(sim.active.monthly)}`;
  kpiFvLabel.textContent = `${sim.years}年後の機会費用（年利${sim.annualRatePercent}%）`;
  kpiFv.textContent = yen(sim.active.futureValue);
  kpiFvSub.textContent = `元本 ${yen(sim.active.principalTotal)} ＋ 運用益 ${yen(sim.active.investmentGain)}`;

  if (sim.hasCutItems) {
    savingsBanner.hidden = false;
    savingsMain.textContent = `年間 ${formatDuration(sim.saved.duration)}（${yen(sim.saved.annual)}）が浮きます`;
    savingsSub.textContent = `その分を年利${sim.annualRatePercent}%で運用できた場合、${sim.years}年後は約 ${yen(sim.saved.futureValue)} に相当します。`;
  } else {
    savingsBanner.hidden = true;
  }

  insightText.textContent = buildInsight(sim);

  const breakdownNodes = sim.breakdown.map(entry => {
    const li = document.createElement("li");
    li.className = entry.enabled ? "breakdown-row" : "breakdown-row is-cut";

    const top = document.createElement("div");
    top.className = "breakdown-row-top";
    const label = document.createElement("span");
    label.textContent = entry.enabled ? entry.name : `${entry.name}（見直し中）`;
    const val = document.createElement("span");
    val.textContent = `${formatDuration(entry.duration)} / ${yen(entry.annual)} (${entry.sharePercent}%)`;
    top.append(label, val);

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(2, entry.sharePercent)}%`;
    track.append(fill);

    li.append(top, track);
    return li;
  });
  breakdownList.replaceChildren(...breakdownNodes);

  const summaryLines = [
    `【人生時間換算シミュレーター結果】`,
    `換算時給：${yen(sim.hourlyWage)}/時`,
    `続ける出費：年 ${yen(sim.active.annual)}（労働 ${formatDuration(sim.active.duration)}／8h換算 ${sim.active.duration.workDays}日分）`,
    `${sim.years}年後の機会費用（年利${sim.annualRatePercent}%）：${yen(sim.active.futureValue)}`,
  ];
  if (sim.hasCutItems) {
    summaryLines.push(`見直しで浮く時間とお金：年 ${formatDuration(sim.saved.duration)} / ${yen(sim.saved.annual)}`);
  }
  summaryLines.push(TOOL_URL);
  lastSummaryText = summaryLines.join("\n");

  const tweetText = sim.hasCutItems
    ? `サブスクと毎日出費を人生時間換算したら、続ける出費は年${formatDuration(sim.active.duration)}、見直しで年${formatDuration(sim.saved.duration)}（${yen(sim.saved.annual)}）浮く結果に。`
    : `サブスクと毎日出費を人生時間換算したら、年間${yen(sim.active.annual)}＝約${formatDuration(sim.active.duration)}（${sim.active.duration.workDays}日分）働いて払ってた。`;

  shareX.href = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(TOOL_URL)}`;
}

function clearCopyFeedback() {
  copyFallback.hidden = true;
  copyFallbackText.value = "";
  copyStatus.textContent = "";
}

function renderAll() {
  clearCopyFeedback();
  const wage = resolveHourlyWage({
    mode: state.wageMode,
    hourlyWage: state.hourlyWage,
    monthlyIncome: state.monthlyIncome,
    monthlyHours: state.monthlyHours,
  });

  if (!wage) {
    effectiveWageBadge.textContent = "時給を入力してください";
    wageError.textContent = "時給（または手取り月収と労働時間）に1以上の数値を入力してください。";
    wageError.hidden = false;
    renderExpenseList(null);
    return;
  }

  wageError.hidden = true;
  effectiveWageBadge.textContent = `換算時給 ${yen(wage)}/時`;
  renderExpenseList(wage);

  const sim = simulateLifeCost({
    items: state.items,
    hourlyWage: wage,
    years: state.years,
    annualRatePercent: state.annualRatePercent,
  });
  if (sim) renderResults(sim);
}

for (const radio of wageModeInputs) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    state.wageMode = radio.value;
    syncWageControls();
    saveState();
    renderAll();
  });
}

inputHourly.addEventListener("input", () => {
  state.hourlyWage = inputHourly.valueAsNumber;
  saveState();
  renderAll();
});

inputMonthlyIncome.addEventListener("input", () => {
  state.monthlyIncome = inputMonthlyIncome.valueAsNumber;
  saveState();
  renderAll();
});

inputMonthlyHours.addEventListener("input", () => {
  state.monthlyHours = inputMonthlyHours.valueAsNumber;
  saveState();
  renderAll();
});

selectYears.addEventListener("change", () => {
  state.years = Number(selectYears.value);
  saveState();
  renderAll();
});

selectRate.addEventListener("change", () => {
  state.annualRatePercent = Number(selectRate.value);
  saveState();
  renderAll();
});

addForm.addEventListener("submit", event => {
  event.preventDefault();
  addError.hidden = true;
  const name = newName.value.trim();
  const amount = newAmount.valueAsNumber;
  const frequency = newFreq.value;

  if (!name) {
    addError.textContent = "項目名を入力してください。";
    addError.hidden = false;
    return;
  }
  if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) {
    addError.textContent = "金額は1円〜1,000万円の整数で入力してください。";
    addError.hidden = false;
    return;
  }

  if (addItem({ name, amount, frequency })) {
    newName.value = "";
    newAmount.value = "";
    newName.focus();
  }
});

resetBtn.addEventListener("click", () => {
  state.items = cloneDefaults();
  saveState();
  renderAll();
});

copyBtn.addEventListener("click", async () => {
  const text = lastSummaryText;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copyFallback.hidden = true;
    copyStatus.textContent = "計算結果をコピーしました。";
  } catch {
    copyFallbackText.value = text;
    copyFallback.hidden = false;
    copyFallbackText.focus();
    copyFallbackText.select();
    copyStatus.textContent = "選択されたテキストをコピーしてください。";
  }
});

syncWageControls();
renderPresets();
renderAll();
app.hidden = false;
