export const MAX_PRICE = 100_000_000;
export const MAX_HOURLY_WAGE = 1_000_000;
export const MAX_MONTHLY_INCOME = 100_000_000;
export const MAX_MONTHLY_HOURS = 744;

export const USAGE_FREQUENCIES = {
  once: { label: "1回きり（体験・旅行・外食）", perYear: 1, singleUse: true },
  daily: { label: "毎日", perYear: 365, singleUse: false },
  weekly3: { label: "週3回", perYear: 156, singleUse: false },
  weekly1: { label: "週1回", perYear: 52, singleUse: false },
  monthly2: { label: "月2回", perYear: 24, singleUse: false },
  monthly1: { label: "月1回", perYear: 12, singleUse: false },
};

export const PURCHASE_PRESETS = [
  { id: "phone", name: "最新スマホ", price: 150000, frequency: "daily", years: 3 },
  { id: "pc", name: "ノートPC", price: 180000, frequency: "daily", years: 4 },
  { id: "bag", name: "ちょっと良いバッグ・靴", price: 45000, frequency: "weekly3", years: 3 },
  { id: "game", name: "ゲーム機・ガジェット", price: 65000, frequency: "weekly3", years: 3 },
  { id: "appliance", name: "時短・こだわり家電", price: 35000, frequency: "daily", years: 3 },
  { id: "trip", name: "週末旅行・ライブ遠征", price: 50000, frequency: "once", years: 1 },
];

function isFiniteRange(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function resolveHourlyWage({ mode = "hourly", hourlyWage, monthlyIncome, monthlyHours }) {
  if (mode === "monthly") {
    if (!isFiniteRange(monthlyIncome, 1, MAX_MONTHLY_INCOME)) return null;
    if (!isFiniteRange(monthlyHours, 1, MAX_MONTHLY_HOURS)) return null;
    return Math.round(monthlyIncome / monthlyHours);
  }
  if (mode === "hourly") {
    if (!isFiniteRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
    return Math.round(hourlyWage);
  }
  return null;
}

export function formatWorkDuration(totalHours) {
  const safeHours = Math.max(0, totalHours);
  const totalMinutes = Math.round(safeHours * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const workDays = Math.round((safeHours / 8) * 10) / 10;
  return { hours, minutes, workDays };
}

export function futureValueLumpSum(principal, years, annualRatePercent) {
  if (!isFiniteRange(principal, 0, MAX_PRICE)) return null;
  if (!Number.isInteger(years) || years < 1 || years > 50) return null;
  if (!isFiniteRange(annualRatePercent, 0, 30)) return null;
  return Math.round(principal * Math.pow(1 + annualRatePercent / 100, years));
}

export function evaluatePurchase({
  name = "欲しいもの",
  price,
  frequency = "weekly3",
  useYears = 2,
  hourlyWage,
  investYears = 10,
  annualRatePercent = 5,
}) {
  if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE) return null;
  const freqMeta = USAGE_FREQUENCIES[frequency];
  if (!freqMeta) return null;
  if (!isFiniteRange(useYears, 0.5, 30)) return null;
  if (!isFiniteRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
  if (!Number.isInteger(investYears) || investYears < 1 || investYears > 50) return null;
  if (!isFiniteRange(annualRatePercent, 0, 30)) return null;

  const laborHours = price / hourlyWage;
  const laborDuration = formatWorkDuration(laborHours);
  const totalUses = freqMeta.singleUse ? 1 : Math.max(1, Math.round(freqMeta.perYear * useYears));
  const costPerUse = Math.round(price / totalUses);
  const minutesPerUse = Math.round((laborHours * 60) / totalUses);

  const futureValue = futureValueLumpSum(price, investYears, annualRatePercent);
  const opportunityGain = futureValue - price;

  let verdict = "じっくり検討";
  let verdictTone = "neutral";
  if (freqMeta.singleUse) {
    verdict = laborDuration.workDays >= 5
      ? "大きな体験投資：72時間寝かせて納得したらOK"
      : "思い出・体験枠：納得できるなら前向き";
    verdictTone = laborDuration.workDays >= 5 ? "caution" : "good";
  } else if (costPerUse <= 300 && minutesPerUse <= 15) {
    verdict = "コスパ良好：1回あたりの負担が軽め";
    verdictTone = "good";
  } else if (laborDuration.workDays >= 10 || costPerUse >= 3000) {
    verdict = "高コスト注意：72時間ルールで保留推奨";
    verdictTone = "caution";
  }

  return {
    name: String(name).trim() || "欲しいもの",
    price,
    frequency,
    frequencyLabel: freqMeta.label,
    singleUse: freqMeta.singleUse,
    useYears,
    hourlyWage,
    laborHours,
    laborDuration,
    totalUses,
    costPerUse,
    minutesPerUse,
    investYears,
    annualRatePercent,
    futureValue,
    opportunityGain,
    verdict,
    verdictTone,
  };
}
