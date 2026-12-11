import {
  PURCHASE_PRESETS,
  evaluatePurchase,
  resolveHourlyWage,
} from "./worth-buying.mjs";

const STORAGE_KEY = "akitosite_worth_buying_v1";
const LIFE_COST_KEY = "akitosite_life_cost_v1";
const TOOL_URL = "https://akitosite.com/tools/worth-buying/";
const HOLD_HOURS = 72;

const app = document.getElementById("worth-buying-app");
const presetChips = document.getElementById("preset-chips");
const inputName = document.getElementById("wb-name");
const inputPrice = document.getElementById("wb-price");
const selectFreq = document.getElementById("wb-freq");
const yearsField = document.getElementById("wb-years-field");
const inputUseYears = document.getElementById("wb-use-years");
const itemError = document.getElementById("item-error");

const wageModeInputs = Array.from(document.querySelectorAll('input[name="wb-wage-mode"]'));
const hourlyField = document.getElementById("wb-hourly-field");
const monthlyIncomeField = document.getElementById("wb-monthly-income-field");
const monthlyHoursField = document.getElementById("wb-monthly-hours-field");
const inputHourly = document.getElementById("wb-hourly");
const inputMonthlyIncome = document.getElementById("wb-monthly-income");
const inputMonthlyHours = document.getElementById("wb-monthly-hours");
const selectInvestYears = document.getElementById("wb-invest-years");
const selectRate = document.getElementById("wb-rate");
const effectiveWageBadge = document.getElementById("effective-wage-badge");
const wageError = document.getElementById("wage-error");

const verdictBanner = document.getElementById("verdict-banner");
const verdictTitle = document.getElementById("verdict-title");
const verdictDesc = document.getElementById("verdict-desc");
const kpiLabor = document.getElementById("kpi-labor");
const kpiDays = document.getElementById("kpi-days");
const kpiPerUse = document.getElementById("kpi-per-use");
const kpiUsesSub = document.getElementById("kpi-uses-sub");
const kpiFvLabel = document.getElementById("kpi-fv-label");
const kpiFv = document.getElementById("kpi-fv");
const kpiFvSub = document.getElementById("kpi-fv-sub");

const holdAddBtn = document.getElementById("hold-add-btn");
const holdCount = document.getElementById("hold-count");
const holdList = document.getElementById("hold-list");
const holdEmpty = document.getElementById("hold-empty");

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
let lastResult = null;
let analyticsSent = false;

function loadSharedWage() {
  try {
    const raw = localStorage.getItem(LIFE_COST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      wageMode: parsed.wageMode === "monthly" ? "monthly" : "hourly",
      hourlyWage: Number(parsed.hourlyWage) || 1500,
      monthlyIncome: Number(parsed.monthlyIncome) || 250000,
      monthlyHours: Number(parsed.monthlyHours) || 160,
    };
  } catch {
    return null;
  }
}

function loadState() {
  const shared = loadSharedWage();
  const fallback = {
    name: "最新スマホ",
    price: 150000,
    frequency: "daily",
    useYears: 3,
    wageMode: shared?.wageMode || "hourly",
    hourlyWage: shared?.hourlyWage || 1500,
    monthlyIncome: shared?.monthlyIncome || 250000,
    monthlyHours: shared?.monthlyHours || 160,
    investYears: 10,
    annualRatePercent: 5,
    holdItems: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      name: typeof parsed.name === "string" ? parsed.name.slice(0, 40) : fallback.name,
      price: Number(parsed.price) || fallback.price,
      frequency: parsed.frequency || fallback.frequency,
      useYears: Number(parsed.useYears) || fallback.useYears,
      wageMode: parsed.wageMode === "monthly" ? "monthly" : "hourly",
      hourlyWage: Number(parsed.hourlyWage) || fallback.hourlyWage,
      monthlyIncome: Number(parsed.monthlyIncome) || fallback.monthlyIncome,
      monthlyHours: Number(parsed.monthlyHours) || fallback.monthlyHours,
      investYears: [5, 10, 20, 30].includes(Number(parsed.investYears)) ? Number(parsed.investYears) : 10,
      annualRatePercent: [0, 3, 5, 7].includes(Number(parsed.annualRatePercent)) ? Number(parsed.annualRatePercent) : 5,
      holdItems: Array.isArray(parsed.holdItems) ? parsed.holdItems.slice(0, 20) : [],
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors.
  }
}

function syncControls() {
  inputName.value = state.name;
  inputPrice.value = String(state.price);
  selectFreq.value = state.frequency;
  inputUseYears.value = String(state.useYears);
  yearsField.hidden = state.frequency === "once";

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
  selectInvestYears.value = String(state.investYears);
  selectRate.value = String(state.annualRatePercent);
}

function renderPresets() {
  const nodes = PURCHASE_PRESETS.map(preset => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = `${preset.name}（${yen(preset.price)}）`;
    btn.addEventListener("click", () => {
      state.name = preset.name;
      state.price = preset.price;
      state.frequency = preset.frequency;
      state.useYears = preset.years;
      syncControls();
      saveState();
      renderAll();
      recordUse();
    });
    return btn;
  });
  presetChips.replaceChildren(...nodes);
}

function recordUse() {
  if (!analyticsSent) {
    analyticsSent = true;
    app.dispatchEvent(new CustomEvent("worth-buying-calculated", { detail: state.wageMode }));
  }
}

function formatHoldRemaining(addedAt) {
  const elapsedHours = (Date.now() - addedAt) / (1000 * 60 * 60);
  if (elapsedHours >= HOLD_HOURS) return "72時間経過・再判断OK";
  const left = Math.ceil(HOLD_HOURS - elapsedHours);
  return `あと${left}時間寝かせる`;
}

function renderHoldList() {
  holdCount.textContent = `${state.holdItems.length}件`;
  holdEmpty.hidden = state.holdItems.length > 0;

  const nodes = state.holdItems.map(item => {
    const li = document.createElement("li");
    li.className = "hold-item";

    const info = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.className = "hold-name";
    nameEl.textContent = item.name;
    const metaEl = document.createElement("div");
    metaEl.className = "hold-meta";
    metaEl.textContent = `${yen(item.price)} / 労働 ${item.laborLabel}（1回 ${yen(item.costPerUse)}）`;
    info.append(nameEl, metaEl);

    const badge = document.createElement("span");
    badge.className = "hold-badge";
    badge.textContent = formatHoldRemaining(item.addedAt);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("aria-label", `${item.name}を保留リストから削除`);
    removeBtn.addEventListener("click", () => {
      state.holdItems = state.holdItems.filter(entry => entry.id !== item.id);
      saveState();
      renderHoldList();
    });

    li.append(info, badge, removeBtn);
    return li;
  });
  holdList.replaceChildren(...nodes);
}

function renderAll() {
  copyFallback.hidden = true;
  copyStatus.textContent = "";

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
    return;
  }
  wageError.hidden = true;
  effectiveWageBadge.textContent = `換算時給 ${yen(wage)}/時`;

  const result = evaluatePurchase({
    name: state.name,
    price: Math.round(state.price),
    frequency: state.frequency,
    useYears: state.useYears,
    hourlyWage: wage,
    investYears: state.investYears,
    annualRatePercent: state.annualRatePercent,
  });

  if (!result) {
    itemError.textContent = "価格（1円以上）と使用年数（0.5〜30年）を正しく入力してください。";
    itemError.hidden = false;
    lastResult = null;
    return;
  }
  itemError.hidden = true;
  lastResult = result;

  verdictBanner.className = `verdict-banner is-${result.verdictTone}`;
  verdictTitle.textContent = result.verdict;
  verdictDesc.textContent = result.singleUse
    ? `「${result.name}」は1回きりの体験に ${formatDuration(result.laborDuration)}（8時間労働で ${result.laborDuration.workDays}日分）の労働を交換するイメージです。`
    : `「${result.name}」を${result.frequencyLabel}で${result.useYears}年使うと計${numFormat.format(result.totalUses)}回。1回あたり${yen(result.costPerUse)}（約${result.minutesPerUse}分分の労働）です。`;

  kpiLabor.textContent = formatDuration(result.laborDuration);
  kpiDays.textContent = `8時間労働で ${result.laborDuration.workDays}日分`;
  kpiPerUse.textContent = `${yen(result.costPerUse)} / 回`;
  kpiUsesSub.textContent = result.singleUse
    ? "単発の買い物・体験"
    : `想定 ${numFormat.format(result.totalUses)}回（約${result.minutesPerUse}分分の労働/回）`;

  kpiFvLabel.textContent = `買わずに${result.investYears}年運用（年利${result.annualRatePercent}%）`;
  kpiFv.textContent = yen(result.futureValue);
  kpiFvSub.textContent = `元本 ${yen(result.price)} ＋ 差額 ＋${yen(result.opportunityGain)}`;

  lastSummaryText = [
    `【衝動買いジャッジ：${result.name}】`,
    `価格：${yen(result.price)}（換算時給 ${yen(result.hourlyWage)}/時）`,
    `労働換算：${formatDuration(result.laborDuration)}（8h換算 ${result.laborDuration.workDays}日分）`,
    `1回あたり：${yen(result.costPerUse)}（想定${numFormat.format(result.totalUses)}回）`,
    `${result.investYears}年後の機会費用（年利${result.annualRatePercent}%）：${yen(result.futureValue)}`,
    TOOL_URL,
  ].join("\n");

  const tweetText = `「${result.name}」（${yen(result.price)}）を時給換算したら【${formatDuration(result.laborDuration)}（${result.laborDuration.workDays}日分）の労働】。1回あたり${yen(result.costPerUse)}、買わずに${result.investYears}年運用すると${yen(result.futureValue)}！`;
  shareX.href = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(TOOL_URL)}`;
}

inputName.addEventListener("input", () => {
  state.name = inputName.value;
  saveState();
  renderAll();
});

inputPrice.addEventListener("input", () => {
  state.price = inputPrice.valueAsNumber;
  saveState();
  renderAll();
  recordUse();
});

selectFreq.addEventListener("change", () => {
  state.frequency = selectFreq.value;
  yearsField.hidden = state.frequency === "once";
  saveState();
  renderAll();
});

inputUseYears.addEventListener("input", () => {
  state.useYears = inputUseYears.valueAsNumber;
  saveState();
  renderAll();
});

for (const radio of wageModeInputs) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    state.wageMode = radio.value;
    syncControls();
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

selectInvestYears.addEventListener("change", () => {
  state.investYears = Number(selectInvestYears.value);
  saveState();
  renderAll();
});

selectRate.addEventListener("change", () => {
  state.annualRatePercent = Number(selectRate.value);
  saveState();
  renderAll();
});

holdAddBtn.addEventListener("click", () => {
  if (!lastResult) return;
  state.holdItems.unshift({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    name: lastResult.name,
    price: lastResult.price,
    costPerUse: lastResult.costPerUse,
    laborLabel: formatDuration(lastResult.laborDuration),
    addedAt: Date.now(),
  });
  state.holdItems = state.holdItems.slice(0, 20);
  saveState();
  renderHoldList();
  copyStatus.textContent = `「${lastResult.name}」を72時間保留リストに追加しました。`;
  recordUse();
});

copyBtn.addEventListener("click", async () => {
  if (!lastSummaryText) return;
  try {
    await navigator.clipboard.writeText(lastSummaryText);
    copyFallback.hidden = true;
    copyStatus.textContent = "ジャッジ結果をコピーしました。";
  } catch {
    copyFallbackText.value = lastSummaryText;
    copyFallback.hidden = false;
    copyFallbackText.focus();
    copyFallbackText.select();
    copyStatus.textContent = "選択されたテキストをコピーしてください。";
  }
});

syncControls();
renderPresets();
renderHoldList();
renderAll();
app.hidden = false;
