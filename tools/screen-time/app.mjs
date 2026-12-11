import {
  SCREEN_PRESETS,
  simulateScreenTime,
} from "./screen-time.mjs";

const STORAGE_KEY = "akitosite_screen_time_v1";
const LIFE_COST_KEY = "akitosite_life_cost_v1";
const TOOL_URL = "https://akitosite.com/tools/screen-time/";

const app = document.getElementById("screen-time-app");
const presetChips = document.getElementById("preset-chips");
const inputHours = document.getElementById("st-hours");
const inputMinutes = document.getElementById("st-minutes");
const inputReduce = document.getElementById("st-reduce");
const inputAge = document.getElementById("st-age");
const inputExpectancy = document.getElementById("st-expectancy");
const inputHourly = document.getElementById("st-hourly");
const wageBadge = document.getElementById("effective-wage-badge");
const errorEl = document.getElementById("st-error");

const kpiYearsLabel = document.getElementById("kpi-years-label");
const kpiAwakeYears = document.getElementById("kpi-awake-years");
const kpiTotalHours = document.getElementById("kpi-total-hours");
const kpiFullYears = document.getElementById("kpi-full-years");
const kpiFullDays = document.getElementById("kpi-full-days");
const kpiWageTotal = document.getElementById("kpi-wage-total");
const kpiWageSub = document.getElementById("kpi-wage-sub");

const recoverBanner = document.getElementById("recover-banner");
const recoverTag = document.getElementById("recover-tag");
const recoverMain = document.getElementById("recover-main");
const recoverSub = document.getElementById("recover-sub");
const dayBar = document.getElementById("day-bar");

const copyBtn = document.getElementById("copy-result");
const shareX = document.getElementById("share-x");
const copyStatus = document.getElementById("copy-status");
const copyFallback = document.getElementById("copy-fallback");
const copyFallbackText = document.getElementById("copy-fallback-text");

const numFormat = new Intl.NumberFormat("ja-JP");

let state = loadState();
let lastSummaryText = "";
let analyticsSent = false;

function loadSharedHourly() {
  try {
    const raw = localStorage.getItem(LIFE_COST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.wageMode === "monthly" && parsed.monthlyIncome && parsed.monthlyHours) {
      return Math.round(Number(parsed.monthlyIncome) / Number(parsed.monthlyHours));
    }
    return Number(parsed.hourlyWage) || null;
  } catch {
    return null;
  }
}

function loadState() {
  const fallback = {
    dailyMinutes: 180,
    reduceMinutes: 60,
    currentAge: 28,
    lifeExpectancy: 85,
    hourlyWage: loadSharedHourly() || 1500,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      dailyMinutes: Number(parsed.dailyMinutes) || fallback.dailyMinutes,
      reduceMinutes: Number.isFinite(Number(parsed.reduceMinutes)) ? Number(parsed.reduceMinutes) : fallback.reduceMinutes,
      currentAge: Number(parsed.currentAge) || fallback.currentAge,
      lifeExpectancy: Number(parsed.lifeExpectancy) || fallback.lifeExpectancy,
      hourlyWage: Number(parsed.hourlyWage) || fallback.hourlyWage,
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
  inputHours.value = String(Math.floor(state.dailyMinutes / 60));
  inputMinutes.value = String(state.dailyMinutes % 60);
  inputReduce.value = String(state.reduceMinutes);
  inputAge.value = String(state.currentAge);
  inputExpectancy.value = String(state.lifeExpectancy);
  inputHourly.value = String(state.hourlyWage);
}

function renderPresets() {
  const nodes = SCREEN_PRESETS.map(preset => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state.dailyMinutes = preset.dailyMinutes;
      state.reduceMinutes = preset.reduceMinutes;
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
    app.dispatchEvent(new CustomEvent("screen-time-calculated", { detail: "standard" }));
  }
}

function formatManYen(yen) {
  if (yen >= 10000) {
    return `約${numFormat.format(Math.round(yen / 10000))}万円`;
  }
  return `${numFormat.format(yen)}円`;
}

function renderDayBar(dailyMinutes) {
  const dailyHours = Math.min(24, dailyMinutes / 60);
  const sleep = 8;
  const work = 8;
  const remainingAfterSleepWork = Math.max(0, 24 - sleep - work);
  const phone = Math.min(remainingAfterSleepWork, dailyHours);
  const free = Math.max(0, remainingAfterSleepWork - phone);

  const segments = [
    ["seg-sleep", sleep, `睡眠 8時間`],
    ["seg-work", work, `仕事・学業 8時間`],
    ["seg-phone", phone, `スマホ ${phone.toFixed(1)}時間`],
    ["seg-free", free, `自由時間 ${free.toFixed(1)}時間`],
  ];

  dayBar.replaceChildren(
    ...segments
      .filter(([, hrs]) => hrs > 0)
      .map(([cls, hrs, label]) => {
        const div = document.createElement("div");
        div.className = cls;
        div.style.width = `${(hrs / 24) * 100}%`;
        div.title = label;
        return div;
      }),
  );
}

function renderAll() {
  copyFallback.hidden = true;
  copyStatus.textContent = "";

  const res = simulateScreenTime({
    dailyMinutes: Math.round(state.dailyMinutes),
    reduceMinutes: Math.round(state.reduceMinutes),
    currentAge: Math.round(state.currentAge),
    lifeExpectancy: Math.round(state.lifeExpectancy),
    hourlyWage: Math.round(state.hourlyWage),
  });

  if (!res) {
    errorEl.textContent = "スマホ時間（1分〜16時間）、年齢（寿命より小さく）、減らす目標（現在の時間以下）、時給を正しく入力してください。";
    errorEl.hidden = false;
    return;
  }
  errorEl.hidden = true;
  wageBadge.textContent = `換算時給 ${numFormat.format(state.hourlyWage)}円/時`;

  kpiYearsLabel.textContent = `残り${res.remainingYears}年でスマホを見る合計`;
  kpiAwakeYears.textContent = `起きている時間で 約${res.awakeYears}年分`;
  kpiTotalHours.textContent = `合計 ${numFormat.format(res.totalHours)}時間（覚醒時間の ${res.awakePercent}%）`;

  kpiFullYears.textContent = `約${res.fullYears24h}年分`;
  kpiFullDays.textContent = `24時間×${numFormat.format(res.fullDays24h)}日分（年間 ${numFormat.format(res.annualHours)}時間）`;

  kpiWageTotal.textContent = formatManYen(res.totalWageEquivalent);
  kpiWageSub.textContent = `自由時間8hのうち ${res.freeTimeSharePercent}% を占有`;

  if (res.reduceMinutes > 0) {
    recoverBanner.hidden = false;
    recoverTag.textContent = `目標：1日${res.reduceMinutes}分だけ減らした場合`;
    recoverMain.textContent = `起きている時間で 約${res.recoveredAwakeYears}年分（${numFormat.format(res.recoveredTotalHours)}時間）を取り戻せます`;
    recoverSub.textContent = `本に換算すると 約${numFormat.format(res.booksEquivalent)}冊分（1冊5h目安）／時給換算で ${formatManYen(res.wageEquivalent)} 相当の自由時間です。`;
  } else {
    recoverBanner.hidden = true;
  }

  renderDayBar(res.dailyMinutes);

  const h = Math.floor(res.dailyMinutes / 60);
  const m = res.dailyMinutes % 60;
  const dailyLabel = m ? `${h}時間${m}分` : `${h}時間`;

  lastSummaryText = [
    "【スクリーンタイム人生換算】",
    `1日のスマホ時間：${dailyLabel}（現在${state.currentAge}歳・残り${res.remainingYears}年）`,
    `合計時間：${numFormat.format(res.totalHours)}時間（起きている時間の約${res.awakeYears}年分）`,
    `1日${res.reduceMinutes}分減らすと戻る時間：${numFormat.format(res.recoveredTotalHours)}時間（約${res.recoveredAwakeYears}年分 / 本${numFormat.format(res.booksEquivalent)}冊分）`,
    TOOL_URL,
  ].join("\n");

  const tweetText = `1日${dailyLabel}スマホを見ると、残り${res.remainingYears}年で合計${numFormat.format(res.totalHours)}時間（起きている人生の約${res.awakeYears}年分）。1日${res.reduceMinutes}分減らすだけで約${res.recoveredAwakeYears}年分（本${numFormat.format(res.booksEquivalent)}冊分）取り戻せる計算に。`;
  shareX.href = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(TOOL_URL)}`;
}

function updateDailyFromInputs() {
  const h = Number.isFinite(inputHours.valueAsNumber) ? Math.max(0, inputHours.valueAsNumber) : 0;
  const m = Number.isFinite(inputMinutes.valueAsNumber) ? Math.max(0, inputMinutes.valueAsNumber) : 0;
  state.dailyMinutes = h * 60 + m;
  saveState();
  renderAll();
  recordUse();
}

inputHours.addEventListener("input", updateDailyFromInputs);
inputMinutes.addEventListener("input", updateDailyFromInputs);

for (const [el, key] of [
  [inputReduce, "reduceMinutes"],
  [inputAge, "currentAge"],
  [inputExpectancy, "lifeExpectancy"],
  [inputHourly, "hourlyWage"],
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
    copyStatus.textContent = "結果をコピーしました。";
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
