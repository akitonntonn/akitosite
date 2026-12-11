import {
  COOK_PRESETS,
  compareCookVsOut,
  resolveHourlyWage,
} from "./cook-vs-out.mjs";

const STORAGE_KEY = "akitosite_cook_vs_out_v1";
const LIFE_COST_KEY = "akitosite_life_cost_v1";
const TOOL_URL = "https://akitosite.com/tools/cook-vs-out/";

const app = document.getElementById("cook-app");
const presetChips = document.getElementById("preset-chips");
const wageModeInputs = Array.from(document.querySelectorAll('input[name="cv-wage-mode"]'));
const hourlyField = document.getElementById("cv-hourly-field");
const monthlyIncomeField = document.getElementById("cv-monthly-income-field");
const monthlyHoursField = document.getElementById("cv-monthly-hours-field");
const inputHourly = document.getElementById("cv-hourly");
const inputMonthlyIncome = document.getElementById("cv-monthly-income");
const inputMonthlyHours = document.getElementById("cv-monthly-hours");
const inputMealsWeek = document.getElementById("cv-meals-week");
const effectiveWageBadge = document.getElementById("effective-wage-badge");
const wageError = document.getElementById("wage-error");
const mealError = document.getElementById("meal-error");

const inputCookCost = document.getElementById("cook-cost");
const inputCookMinutes = document.getElementById("cook-minutes");
const inputOutCost = document.getElementById("out-cost");
const inputOutMinutes = document.getElementById("out-minutes");

const winnerTitle = document.getElementById("winner-title");
const winnerSub = document.getElementById("winner-sub");
const kpiBreakeven = document.getElementById("kpi-breakeven");
const kpiImplied = document.getElementById("kpi-implied");
const kpiImpliedSub = document.getElementById("kpi-implied-sub");
const kpiAnnualLabel = document.getElementById("kpi-annual-label");
const kpiAnnualCash = document.getElementById("kpi-annual-cash");
const kpiAnnualHours = document.getElementById("kpi-annual-hours");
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
  const base = COOK_PRESETS[0];
  const fallback = {
    wageMode: shared?.wageMode || "hourly",
    hourlyWage: shared?.hourlyWage || 1500,
    monthlyIncome: shared?.monthlyIncome || 250000,
    monthlyHours: shared?.monthlyHours || 160,
    mealsPerWeek: base.mealsPerWeek,
    cookCost: base.cook.cost,
    cookMinutes: base.cook.minutes,
    outCost: base.out.cost,
    outMinutes: base.out.minutes,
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
      mealsPerWeek: Number(parsed.mealsPerWeek) || fallback.mealsPerWeek,
      cookCost: Number.isFinite(Number(parsed.cookCost)) ? Number(parsed.cookCost) : fallback.cookCost,
      cookMinutes: Number.isFinite(Number(parsed.cookMinutes)) ? Number(parsed.cookMinutes) : fallback.cookMinutes,
      outCost: Number.isFinite(Number(parsed.outCost)) ? Number(parsed.outCost) : fallback.outCost,
      outMinutes: Number.isFinite(Number(parsed.outMinutes)) ? Number(parsed.outMinutes) : fallback.outMinutes,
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
  inputMealsWeek.value = String(state.mealsPerWeek);

  inputCookCost.value = String(state.cookCost);
  inputCookMinutes.value = String(state.cookMinutes);
  inputOutCost.value = String(state.outCost);
  inputOutMinutes.value = String(state.outMinutes);
}

function renderPresets() {
  const nodes = COOK_PRESETS.map(preset => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state.cookCost = preset.cook.cost;
      state.cookMinutes = preset.cook.minutes;
      state.outCost = preset.out.cost;
      state.outMinutes = preset.out.minutes;
      state.mealsPerWeek = preset.mealsPerWeek;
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
    app.dispatchEvent(new CustomEvent("cook-vs-out-calculated", { detail: state.wageMode }));
  }
}

function renderBars(res) {
  const maxCost = Math.max(1, res.cook.effectivePerMeal, res.out.effectivePerMeal);
  const rows = [
    ["自炊（1食）", res.cook],
    ["外食・弁当・デリバリー（1食）", res.out],
  ];

  compareBars.replaceChildren(
    ...rows.map(([label, item]) => {
      const group = document.createElement("div");
      group.className = "bar-group";

      const header = document.createElement("div");
      header.className = "bar-header";
      const t = document.createElement("span");
      t.textContent = label;
      const v = document.createElement("span");
      v.textContent = `実質 ${yen(item.effectivePerMeal)} / 食`;
      header.append(t, v);

      const sub = document.createElement("div");
      sub.className = "bar-sub";
      sub.textContent = `支払い ${yen(item.cost)} ＋ 手間 ${item.minutes}分（${yen(item.timeValue)}相当）`;

      const track = document.createElement("div");
      track.className = "stacked-track";
      const cashSeg = document.createElement("div");
      cashSeg.className = "seg-cash";
      cashSeg.style.width = `${(item.cost / maxCost) * 100}%`;
      const timeSeg = document.createElement("div");
      timeSeg.className = "seg-time";
      timeSeg.style.width = `${(item.timeValue / maxCost) * 100}%`;
      track.append(cashSeg, timeSeg);

      group.append(header, sub, track);
      return group;
    }),
  );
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

  const res = compareCookVsOut({
    cookCost: Math.round(state.cookCost),
    cookMinutes: Math.round(state.cookMinutes),
    outCost: Math.round(state.outCost),
    outMinutes: Math.round(state.outMinutes),
    mealsPerWeek: Math.round(state.mealsPerWeek),
    hourlyWage: wage,
  });

  if (!res) {
    mealError.textContent = "金額・時間（0〜360分）・週の回数（1〜21回）を正しく入力してください。";
    mealError.hidden = false;
    return;
  }
  mealError.hidden = true;

  const absDiff = Math.abs(res.diffPerMeal);
  if (res.winner === "cook") {
    winnerTitle.textContent = `時間価値を含めても「自炊」が1食あたり ${yen(absDiff)} お得`;
    winnerSub.textContent = `年${res.annualMeals}食で実質 ${yen(Math.abs(res.annualEffectiveDiff))} の差。`;
  } else if (res.winner === "out") {
    winnerTitle.textContent = `あなたの時給なら「外食・弁当」が1食あたり ${yen(absDiff)} お得`;
    winnerSub.textContent = `食費と時間の合計で外食の実質コストが下がります。`;
  } else {
    winnerTitle.textContent = "1食あたりの実質コストは自炊と外食でほぼ同じです";
    winnerSub.textContent = "栄養・気分転換・その日の疲れ具合で決めるのがおすすめです。";
  }

  const breakEvenLabel = res.breakEvenOutCost < 0
    ? "外食が無料でも自炊が有利"
    : `${yen(res.breakEvenOutCost)}以下で外食が同等以下`;
  kpiBreakeven.textContent = breakEvenLabel;

  if (res.impliedCookHourlyWage === null) {
    kpiImplied.textContent = "—";
    kpiImpliedSub.textContent = "自炊にかかる時間が外食と同じか短いため、追加の手間はありません。";
  } else if (res.impliedCookHourlyWage >= 0) {
    kpiImplied.textContent = `${yen(res.impliedCookHourlyWage)} / 時`;
    kpiImpliedSub.textContent = res.impliedCookHourlyWage >= wage
      ? `あなたの時給（${yen(wage)}）より高効率！`
      : `あなたの時給（${yen(wage)}）より低め`;
  } else {
    kpiImplied.textContent = `-${yen(Math.abs(res.impliedCookHourlyWage))} / 時`;
    kpiImpliedSub.textContent = "外食の方が金額も安い状態です";
  }

  kpiAnnualLabel.textContent = `年間の現金・時間差（週${res.mealsPerWeek}回）`;
  if (res.annualCashSavedByCook >= 0) {
    kpiAnnualCash.textContent = `自炊で年 ${yen(res.annualCashSavedByCook)} 節約`;
  } else {
    kpiAnnualCash.textContent = `外食が年 ${yen(Math.abs(res.annualCashSavedByCook))} 安い`;
  }
  kpiAnnualHours.textContent = res.annualHoursDiff >= 0
    ? `外食の方が年 ${res.annualHoursDiff}時間の自由時間増`
    : `自炊の方が年 ${Math.abs(res.annualHoursDiff)}時間短い`;

  renderBars(res);

  lastSummaryText = [
    "【自炊 vs 外食・デリバリー 時給コスパ判定】",
    `換算時給：${yen(res.hourlyWage)}/時（週${res.mealsPerWeek}回比較）`,
    `自炊：材料費${yen(res.cook.cost)}＋${res.cook.minutes}分（実質 ${yen(res.cook.effectivePerMeal)}/食）`,
    `外食等：支払${yen(res.out.cost)}＋${res.out.minutes}分（実質 ${yen(res.out.effectivePerMeal)}/食）`,
    `時間を買う損益分岐ライン：${breakEvenLabel}`,
    res.impliedCookHourlyWage !== null ? `自炊の実質時給：${yen(res.impliedCookHourlyWage)}/時` : "",
    TOOL_URL,
  ].filter(Boolean).join("\n");

  const tweetText = res.impliedCookHourlyWage !== null
    ? `時給${yen(res.hourlyWage)}で自炊(${yen(res.cook.cost)}/${res.cook.minutes}分)vs外食(${yen(res.out.cost)}/${res.out.minutes}分)を計算したら、自炊は「時給${yen(res.impliedCookHourlyWage)}の作業」で、損益分岐の目安は「${breakEvenLabel}」。`
    : `自炊vs外食の1食あたり実質コストを計算！年${res.annualMeals}回の選択で見えるお金と時間のバランス。`;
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

for (const [el, key] of [
  [inputHourly, "hourlyWage"],
  [inputMonthlyIncome, "monthlyIncome"],
  [inputMonthlyHours, "monthlyHours"],
  [inputMealsWeek, "mealsPerWeek"],
  [inputCookCost, "cookCost"],
  [inputCookMinutes, "cookMinutes"],
  [inputOutCost, "outCost"],
  [inputOutMinutes, "outMinutes"],
]) {
  el.addEventListener("input", () => {
    state[key] = el.valueAsNumber;
    saveState();
    renderAll();
    recordUse();
  });
}

copyBtn.addEventListener("click", async () => {
  if (!lastSummaryText) return;
  try {
    await navigator.clipboard.writeText(lastSummaryText);
    copyFallback.hidden = true;
    copyStatus.textContent = "判定結果をコピーしました。";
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
