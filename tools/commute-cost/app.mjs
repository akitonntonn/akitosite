import {
  COMMUTE_PRESETS,
  compareCommutePlans,
  resolveHourlyWage,
} from "./commute-cost.mjs";

const STORAGE_KEY = "akitosite_commute_cost_v1";
const LIFE_COST_KEY = "akitosite_life_cost_v1";
const TOOL_URL = "https://akitosite.com/tools/commute-cost/";

const app = document.getElementById("commute-app");
const presetChips = document.getElementById("preset-chips");
const wageModeInputs = Array.from(document.querySelectorAll('input[name="cm-wage-mode"]'));
const hourlyField = document.getElementById("cm-hourly-field");
const monthlyIncomeField = document.getElementById("cm-monthly-income-field");
const monthlyHoursField = document.getElementById("cm-monthly-hours-field");
const inputHourly = document.getElementById("cm-hourly");
const inputMonthlyIncome = document.getElementById("cm-monthly-income");
const inputMonthlyHours = document.getElementById("cm-monthly-hours");
const inputWorkDays = document.getElementById("cm-work-days");
const selectYears = document.getElementById("cm-years");
const effectiveWageBadge = document.getElementById("effective-wage-badge");
const wageError = document.getElementById("wage-error");
const planError = document.getElementById("plan-error");

const nearName = document.getElementById("near-name");
const nearRent = document.getElementById("near-rent");
const nearMinutes = document.getElementById("near-minutes");
const nearTransport = document.getElementById("near-transport");

const farName = document.getElementById("far-name");
const farRent = document.getElementById("far-rent");
const farMinutes = document.getElementById("far-minutes");
const farTransport = document.getElementById("far-transport");

const winnerTitle = document.getElementById("winner-title");
const winnerSub = document.getElementById("winner-sub");
const kpiTimeDiff = document.getElementById("kpi-time-diff");
const kpiTimeDays = document.getElementById("kpi-time-days");
const kpiBreakeven = document.getElementById("kpi-breakeven");
const kpiPeriodLabel = document.getElementById("kpi-period-label");
const kpiPeriodDiff = document.getElementById("kpi-period-diff");
const kpiPeriodSub = document.getElementById("kpi-period-sub");
const compareBars = document.getElementById("compare-bars");

const copyBtn = document.getElementById("copy-result");
const shareX = document.getElementById("share-x");
const copyStatus = document.getElementById("copy-status");
const copyFallback = document.getElementById("copy-fallback");
const copyFallbackText = document.getElementById("copy-fallback-text");

const numFormat = new Intl.NumberFormat("ja-JP");
const yen = value => `${numFormat.format(value)}円`;

let state = loadState();
let lastSummaryText = "";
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
  const base = COMMUTE_PRESETS[0];
  const fallback = {
    wageMode: shared?.wageMode || "hourly",
    hourlyWage: shared?.hourlyWage || 1500,
    monthlyIncome: shared?.monthlyIncome || 250000,
    monthlyHours: shared?.monthlyHours || 160,
    workDaysPerMonth: base.workDaysPerMonth,
    years: 3,
    near: { ...base.near },
    far: { ...base.far },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      wageMode: parsed.wageMode === "monthly" ? "monthly" : "hourly",
      hourlyWage: Number(parsed.hourlyWage) || fallback.hourlyWage,
      monthlyIncome: Number(parsed.monthlyIncome) || fallback.monthlyIncome,
      monthlyHours: Number(parsed.monthlyHours) || fallback.monthlyHours,
      workDaysPerMonth: Number(parsed.workDaysPerMonth) || 20,
      years: [1, 2, 3, 5, 10].includes(Number(parsed.years)) ? Number(parsed.years) : 3,
      near: parsed.near ? { ...fallback.near, ...parsed.near } : fallback.near,
      far: parsed.far ? { ...fallback.far, ...parsed.far } : fallback.far,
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
  inputWorkDays.value = String(state.workDaysPerMonth);
  selectYears.value = String(state.years);

  nearName.value = state.near.name;
  nearRent.value = String(state.near.rent);
  nearMinutes.value = String(state.near.commuteMinutes);
  nearTransport.value = String(state.near.transport);

  farName.value = state.far.name;
  farRent.value = String(state.far.rent);
  farMinutes.value = String(state.far.commuteMinutes);
  farTransport.value = String(state.far.transport);
}

function renderPresets() {
  const nodes = COMMUTE_PRESETS.map(preset => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state.near = { ...preset.near };
      state.far = { ...preset.far };
      state.workDaysPerMonth = preset.workDaysPerMonth;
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
    app.dispatchEvent(new CustomEvent("commute-cost-calculated", { detail: state.wageMode }));
  }
}

function renderCompareBars(res) {
  const maxCost = Math.max(1, res.near.monthlyEffectiveCost, res.far.monthlyEffectiveCost);

  const items = [res.near, res.far].map(plan => {
    const group = document.createElement("div");
    group.className = "bar-group";

    const header = document.createElement("div");
    header.className = "bar-header";
    const title = document.createElement("span");
    title.textContent = plan.name;
    const total = document.createElement("span");
    total.textContent = `実質 月 ${yen(plan.monthlyEffectiveCost)}`;
    header.append(title, total);

    const sub = document.createElement("div");
    sub.className = "bar-sub";
    sub.textContent = `現金 ${yen(plan.monthlyCashCost)} ＋ 通勤時間 ${plan.monthlyCommuteHours}時間（${yen(plan.monthlyTimeValue)}相当／年${plan.annualCommuteHours}h）`;

    const track = document.createElement("div");
    track.className = "stacked-track";
    const cashSeg = document.createElement("div");
    cashSeg.className = "seg-cash";
    cashSeg.style.width = `${(plan.monthlyCashCost / maxCost) * 100}%`;
    const timeSeg = document.createElement("div");
    timeSeg.className = "seg-time";
    timeSeg.style.width = `${(plan.monthlyTimeValue / maxCost) * 100}%`;
    track.append(cashSeg, timeSeg);

    group.append(header, sub, track);
    return group;
  });

  compareBars.replaceChildren(...items);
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

  const res = compareCommutePlans({
    near: {
      name: state.near.name,
      rent: Math.round(state.near.rent),
      commuteMinutes: Math.round(state.near.commuteMinutes),
      transport: Math.round(state.near.transport),
    },
    far: {
      name: state.far.name,
      rent: Math.round(state.far.rent),
      commuteMinutes: Math.round(state.far.commuteMinutes),
      transport: Math.round(state.far.transport),
    },
    workDaysPerMonth: Math.round(state.workDaysPerMonth),
    hourlyWage: wage,
    years: state.years,
  });

  if (!res) {
    planError.textContent = "家賃・通勤時間（0〜240分）・出社日数（1〜31日）を正しく入力してください。";
    planError.hidden = false;
    return;
  }
  planError.hidden = true;

  const absDiffMonthly = Math.abs(res.effectiveDiffMonthly);
  const absDiffPeriod = Math.abs(res.effectiveDiffPeriod);

  if (res.winner === "near") {
    winnerTitle.textContent = `時間価値を含めると「${res.near.name}」が実質 月${yen(absDiffMonthly)} お得`;
    winnerSub.textContent = `現金では「${res.far.name}」が月${yen(Math.abs(res.cashDiffMonthly))}安いものの、通勤時間の差（年${res.savedHoursAnnual}時間）を時給換算すると逆転します。`;
  } else if (res.winner === "far") {
    winnerTitle.textContent = `時間価値を含めても「${res.far.name}」が実質 月${yen(absDiffMonthly)} お得`;
    winnerSub.textContent = `家賃・交通費の差が通勤時間の価値を上回っています。ただし年間${Math.abs(res.savedHoursAnnual)}時間の移動時間とのトレードオフになります。`;
  } else {
    winnerTitle.textContent = "時間価値を含めると2つのプランはほぼ互角です";
    winnerSub.textContent = "金額面は同じなので、体力・満員電車のストレス・住環境の好みで決めるのがおすすめです。";
  }

  const savedAbs = Math.abs(res.savedHoursAnnual);
  const fasterLabel = res.savedHoursAnnual >= 0 ? res.near.name : res.far.name;
  kpiTimeDiff.textContent = `年 ${numFormat.format(savedAbs)}時間`;
  kpiTimeDays.textContent = `24時間換算で ${Math.abs(res.savedFullDaysAnnual)}日分（${fasterLabel}が短縮）`;

  kpiBreakeven.textContent = `月 ${yen(res.breakEvenRentDiffMonthly)}以内`;
  kpiPeriodLabel.textContent = `${res.years}年間の実質コスト差`;
  kpiPeriodDiff.textContent = yen(absDiffPeriod);
  kpiPeriodSub.textContent = res.winner === "near"
    ? `${res.near.name}が${res.years}年で ${yen(absDiffPeriod)}分トク`
    : res.winner === "far"
      ? `${res.far.name}が${res.years}年で ${yen(absDiffPeriod)}分トク`
      : "ほぼ同額";

  renderCompareBars(res);

  lastSummaryText = [
    "【職住近接 vs 郊外 損益シミュレーター】",
    `換算時給：${yen(res.hourlyWage)}/時（月${res.workDaysPerMonth}日出社）`,
    `${res.near.name}：現金 月${yen(res.near.monthlyCashCost)} ＋ 通勤 ${res.near.monthlyCommuteHours}h（実質 月${yen(res.near.monthlyEffectiveCost)}）`,
    `${res.far.name}：現金 月${yen(res.far.monthlyCashCost)} ＋ 通勤 ${res.far.monthlyCommuteHours}h（実質 月${yen(res.far.monthlyEffectiveCost)}）`,
    `年間通勤時間の差：${numFormat.format(savedAbs)}時間（24h換算 ${Math.abs(res.savedFullDaysAnnual)}日分）`,
    `損益分岐点の家賃差：月${yen(res.breakEvenRentDiffMonthly)}以内なら職住近接が有利`,
    TOOL_URL,
  ].join("\n");

  const tweetText = res.winner === "near"
    ? `職住近接vs郊外を時給${yen(res.hourlyWage)}で計算したら、年間${numFormat.format(savedAbs)}時間（24h換算${Math.abs(res.savedFullDaysAnnual)}日分）の通勤差で「${res.near.name}」が実質月${yen(absDiffMonthly)}トクという結果に。`
    : `職住近接vs郊外を時給${yen(res.hourlyWage)}で計算したら、家賃差が効いて「${res.far.name}」が実質月${yen(absDiffMonthly)}トク（ただし通勤時間 年${numFormat.format(savedAbs)}時間差）。`;
  shareX.href = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(TOOL_URL)}`;
}

for (const radio of wageModeInputs) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    state.wageMode = radio.value;
    syncControls();
    saveState();
    renderAll();
  });
}

const bindNumeric = (el, setter) => {
  el.addEventListener("input", () => {
    setter(el.valueAsNumber);
    saveState();
    renderAll();
    recordUse();
  });
};

bindNumeric(inputHourly, v => { state.hourlyWage = v; });
bindNumeric(inputMonthlyIncome, v => { state.monthlyIncome = v; });
bindNumeric(inputMonthlyHours, v => { state.monthlyHours = v; });
bindNumeric(inputWorkDays, v => { state.workDaysPerMonth = v; });

selectYears.addEventListener("change", () => {
  state.years = Number(selectYears.value);
  saveState();
  renderAll();
});

nearName.addEventListener("input", () => { state.near.name = nearName.value; saveState(); renderAll(); });
farName.addEventListener("input", () => { state.far.name = farName.value; saveState(); renderAll(); });

bindNumeric(nearRent, v => { state.near.rent = v; });
bindNumeric(nearMinutes, v => { state.near.commuteMinutes = v; });
bindNumeric(nearTransport, v => { state.near.transport = v; });
bindNumeric(farRent, v => { state.far.rent = v; });
bindNumeric(farMinutes, v => { state.far.commuteMinutes = v; });
bindNumeric(farTransport, v => { state.far.transport = v; });

copyBtn.addEventListener("click", async () => {
  if (!lastSummaryText) return;
  try {
    await navigator.clipboard.writeText(lastSummaryText);
    copyFallback.hidden = true;
    copyStatus.textContent = "比較結果をコピーしました。";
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
renderAll();
app.hidden = false;
