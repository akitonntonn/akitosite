import {
  FREELANCE_PRESETS,
  calculateFreelanceTarget,
} from "./freelance-rate.mjs";

const STORAGE_KEY = "akitosite_freelance_rate_v1";
const TOOL_URL = "https://akitosite.com/tools/freelance-rate/";

const app = document.getElementById("freelance-app");
const presetChips = document.getElementById("preset-chips");
const inputTakeHome = document.getElementById("fr-takehome");
const inputBonus = document.getElementById("fr-bonus");
const inputExpenses = document.getElementById("fr-expenses");
const inputTaxRate = document.getElementById("fr-tax-rate");
const inputBillableHours = document.getElementById("fr-billable-hours");
const selectBuffer = document.getElementById("fr-buffer");
const multiplierBadge = document.getElementById("multiplier-badge");
const errorEl = document.getElementById("fr-error");

const kpiHourly = document.getElementById("kpi-hourly");
const kpiDaily = document.getElementById("kpi-daily");
const kpiMonthlyRev = document.getElementById("kpi-monthly-rev");
const kpiTakeHomeEq = document.getElementById("kpi-takehome-eq");
const kpiAnnualRev = document.getElementById("kpi-annual-rev");
const kpiAnnualTakeHome = document.getElementById("kpi-annual-takehome");

const gapMain = document.getElementById("gap-main");
const gapSub = document.getElementById("gap-sub");
const revBar = document.getElementById("rev-bar");
const legendList = document.getElementById("legend-list");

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

function loadState() {
  const base = FREELANCE_PRESETS[1];
  const fallback = {
    monthlyTakeHome: base.monthlyTakeHome,
    annualBonusTakeHome: base.annualBonusTakeHome,
    monthlyExpenses: base.monthlyExpenses,
    taxAndInsuranceRate: base.taxAndInsuranceRate,
    billableHoursPerMonth: base.billableHoursPerMonth,
    bufferRate: base.bufferRate,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      monthlyTakeHome: Number(parsed.monthlyTakeHome) || fallback.monthlyTakeHome,
      annualBonusTakeHome: Number.isFinite(Number(parsed.annualBonusTakeHome)) ? Number(parsed.annualBonusTakeHome) : fallback.annualBonusTakeHome,
      monthlyExpenses: Number.isFinite(Number(parsed.monthlyExpenses)) ? Number(parsed.monthlyExpenses) : fallback.monthlyExpenses,
      taxAndInsuranceRate: Number(parsed.taxAndInsuranceRate) || fallback.taxAndInsuranceRate,
      billableHoursPerMonth: Number(parsed.billableHoursPerMonth) || fallback.billableHoursPerMonth,
      bufferRate: [0, 10, 15, 20, 30].includes(Number(parsed.bufferRate)) ? Number(parsed.bufferRate) : fallback.bufferRate,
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
  inputTakeHome.value = String(state.monthlyTakeHome);
  inputBonus.value = String(state.annualBonusTakeHome);
  inputExpenses.value = String(state.monthlyExpenses);
  inputTaxRate.value = String(state.taxAndInsuranceRate);
  inputBillableHours.value = String(state.billableHoursPerMonth);
  selectBuffer.value = String(state.bufferRate);
}

function renderPresets() {
  const nodes = FREELANCE_PRESETS.map(preset => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state = {
        monthlyTakeHome: preset.monthlyTakeHome,
        annualBonusTakeHome: preset.annualBonusTakeHome,
        monthlyExpenses: preset.monthlyExpenses,
        taxAndInsuranceRate: preset.taxAndInsuranceRate,
        billableHoursPerMonth: preset.billableHoursPerMonth,
        bufferRate: preset.bufferRate,
      };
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
    app.dispatchEvent(new CustomEvent("freelance-rate-calculated", { detail: "standard" }));
  }
}

function renderBreakdown(res) {
  const parts = [
    ["seg-net", "net", "手取り相当", res.targetAnnualTakeHome],
    ["seg-tax", "tax", "税金・国保・年金目安", res.annualTaxAndInsurance],
    ["seg-exp", "exp", "年間経費", res.annualExpenses],
    ["seg-buf", "buf", "バッファ（有給・閑散期備え）", res.annualBuffer],
  ];
  const total = Math.max(1, res.requiredAnnualRevenue);

  revBar.replaceChildren(
    ...parts
      .filter(([, , , val]) => val > 0)
      .map(([cls, , label, val]) => {
        const div = document.createElement("div");
        div.className = cls;
        div.style.width = `${(val / total) * 100}%`;
        div.title = `${label}: ${yen(val)}`;
        return div;
      }),
  );

  legendList.replaceChildren(
    ...parts.map(([, swatchCls, label, val]) => {
      const li = document.createElement("li");
      const sw = document.createElement("i");
      sw.className = `swatch ${swatchCls}`;
      const text = document.createElement("span");
      text.textContent = `${label}：${yen(val)}`;
      li.append(sw, text);
      return li;
    }),
  );
}

function renderAll() {
  copyFallback.hidden = true;
  copyStatus.textContent = "";

  const res = calculateFreelanceTarget({
    monthlyTakeHome: Math.round(state.monthlyTakeHome),
    annualBonusTakeHome: Math.round(state.annualBonusTakeHome),
    monthlyExpenses: Math.round(state.monthlyExpenses),
    taxAndInsuranceRate: state.taxAndInsuranceRate,
    billableHoursPerMonth: Math.round(state.billableHoursPerMonth),
    bufferRate: state.bufferRate,
  });

  if (!res) {
    errorEl.textContent = "月手取り（5万円以上）、税・社保率（5〜55%）、請求時間（20〜300時間）を正しく入力してください。";
    errorEl.hidden = false;
    return;
  }
  errorEl.hidden = true;

  multiplierBadge.textContent = `会社員手取り時給の 約${res.multiplier}倍が必要`;
  kpiHourly.textContent = `${yen(res.requiredHourlyRate)} / 時`;
  kpiDaily.textContent = `8時間稼働あたり 日給 ${yen(res.requiredDailyRate)}`;
  kpiMonthlyRev.textContent = `${yen(res.requiredMonthlyRevenue)} / 月`;
  kpiTakeHomeEq.textContent = `手取り月平均 ${yen(res.targetMonthlyTakeHomeEquivalent)} 相当に対して`;
  kpiAnnualRev.textContent = `${yen(res.requiredAnnualRevenue)} / 年`;
  kpiAnnualTakeHome.textContent = `年間手取り目標 ${yen(res.targetAnnualTakeHome)}`;

  gapMain.textContent = `会社員の手取り時給 ${yen(res.employeeEffectiveHourly)} と同水準を守るなら、請求単価は ${yen(res.requiredHourlyRate)}/時（約${res.multiplier}倍）が目安です。`;
  gapSub.textContent = `目標手取りに加え、売上で経費（年${yen(res.annualExpenses)}）と税・社会保険の目安を賄う試算です。時間単価は請求できる時間で計算しています。`;

  renderBreakdown(res);

  lastSummaryText = [
    "【フリーランス必要売上・単価逆算】",
    `目標の年間手取り：${yen(res.targetAnnualTakeHome)}（月平均 ${yen(res.targetMonthlyTakeHomeEquivalent)}）`,
    `必要な年間売上：${yen(res.requiredAnnualRevenue)}（月 ${yen(res.requiredMonthlyRevenue)}）`,
    `必要な最低時間単価：${yen(res.requiredHourlyRate)}/時（月${res.billableHoursPerMonth}時間請求・日給換算 ${yen(res.requiredDailyRate)}）`,
    `会社員手取り時給（${yen(res.employeeEffectiveHourly)}）の約${res.multiplier}倍`,
    TOOL_URL,
  ].join("\n");

  const tweetText = `会社員と同じ年間手取り${yen(res.targetAnnualTakeHome)}をフリーランスで守るには、経費・国保・有給なし込みで【年商${yen(res.requiredAnnualRevenue)}・請求時給${yen(res.requiredHourlyRate)}（手取り時給の${res.multiplier}倍）】が必要という試算に。`;
  shareX.href = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(TOOL_URL)}`;
}

for (const [el, key] of [
  [inputTakeHome, "monthlyTakeHome"],
  [inputBonus, "annualBonusTakeHome"],
  [inputExpenses, "monthlyExpenses"],
  [inputTaxRate, "taxAndInsuranceRate"],
  [inputBillableHours, "billableHoursPerMonth"],
]) {
  el.addEventListener("input", () => {
    state[key] = el.valueAsNumber;
    saveState();
    renderAll();
    recordUse();
  });
}

selectBuffer.addEventListener("change", () => {
  state.bufferRate = Number(selectBuffer.value);
  saveState();
  renderAll();
  recordUse();
});

copyBtn.addEventListener("click", async () => {
  if (!lastSummaryText) return;
  try {
    await navigator.clipboard.writeText(lastSummaryText);
    copyFallback.hidden = true;
    copyStatus.textContent = "逆算結果をコピーしました。";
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
