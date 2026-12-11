export const MAX_HOURLY_WAGE = 1_000_000;
export const MAX_MONTHLY_INCOME = 100_000_000;
export const MAX_MONTHLY_HOURS = 744;
export const MAX_AMOUNT = 10_000_000;
export const MAX_ITEMS = 50;

export const FREQUENCIES = {
  daily: { label: "毎日", perYear: 365 },
  weekly3: { label: "週3回", perYear: 156 },
  weekly2: { label: "週2回", perYear: 104 },
  weekly1: { label: "週1回", perYear: 52 },
  monthly: { label: "毎月", perYear: 12 },
  yearly: { label: "毎年", perYear: 1 },
};

export const PRESET_ITEMS = [
  { id: "cafe", name: "カフェラテ", amount: 500, frequency: "daily" },
  { id: "video", name: "動画サブスク", amount: 1490, frequency: "monthly" },
  { id: "music", name: "音楽サブスク", amount: 1080, frequency: "monthly" },
  { id: "convenience", name: "コンビニちょい買い", amount: 600, frequency: "weekly3" },
  { id: "gym", name: "ジム・習い事", amount: 8000, frequency: "monthly" },
  { id: "mobile", name: "通信費・オプション", amount: 4000, frequency: "monthly" },
  { id: "taxi", name: "タクシー・配車", amount: 2000, frequency: "weekly1" },
  { id: "delivery", name: "フードデリバリー", amount: 2200, frequency: "weekly1" },
];

export const DEFAULT_ITEMS = [
  { id: "cafe", name: "カフェラテ", amount: 500, frequency: "daily", enabled: true },
  { id: "video", name: "動画サブスク", amount: 1490, frequency: "monthly", enabled: true },
  { id: "convenience", name: "コンビニちょい買い", amount: 600, frequency: "weekly3", enabled: true },
];

function isFinitePositive(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Derive effective hourly wage from either direct hourly wage or monthly net income / hours.
 */
export function resolveHourlyWage({ mode = "hourly", hourlyWage, monthlyIncome, monthlyHours }) {
  if (mode === "monthly") {
    if (!isFinitePositive(monthlyIncome, 1, MAX_MONTHLY_INCOME)) return null;
    if (!isFinitePositive(monthlyHours, 1, MAX_MONTHLY_HOURS)) return null;
    return Math.round(monthlyIncome / monthlyHours);
  }
  if (mode === "hourly") {
    if (!isFinitePositive(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
    return Math.round(hourlyWage);
  }
  return null;
}

/**
 * Calculate annual cost for a single expense item.
 */
export function annualizeAmount(amount, frequency) {
  const meta = FREQUENCIES[frequency];
  if (!meta) return null;
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT) return null;
  return amount * meta.perYear;
}

/**
 * Future value of end-of-month contributions over `years` at annual rate `annualRatePercent`.
 */
export function futureValueMonthly(monthlyContribution, years, annualRatePercent) {
  if (!isFinitePositive(monthlyContribution, 0, 1_000_000_000)) return null;
  if (!Number.isInteger(years) || years < 1 || years > 50) return null;
  if (!isFinitePositive(annualRatePercent, 0, 30)) return null;

  const months = years * 12;
  if (annualRatePercent === 0) {
    return Math.round(monthlyContribution * months);
  }
  const r = annualRatePercent / 100 / 12;
  const fv = monthlyContribution * ((Math.pow(1 + r, months) - 1) / r);
  return Math.round(fv);
}

/**
 * Format hours (float) into `{ hours, minutes, workDays }` where 1 workDay = 8 hours.
 */
export function formatWorkDuration(totalHours) {
  const safeHours = Math.max(0, totalHours);
  const totalMinutes = Math.round(safeHours * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const workDays = Math.round((safeHours / 8) * 10) / 10;
  return { hours, minutes, workDays };
}

/**
 * Run full life-time cost simulation for all items and return active + potential savings metrics.
 */
export function simulateLifeCost({ items, hourlyWage, years = 10, annualRatePercent = 5 }) {
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
  if (!isFinitePositive(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
  if (!Number.isInteger(years) || years < 1 || years > 50) return null;
  if (!isFinitePositive(annualRatePercent, 0, 30)) return null;

  const breakdown = [];
  let totalAnnual = 0;
  let activeAnnual = 0;
  let cutAnnual = 0;

  for (const raw of items) {
    if (!raw || typeof raw.name !== "string") return null;
    const annual = annualizeAmount(raw.amount, raw.frequency);
    if (annual === null) return null;

    const enabled = raw.enabled !== false;
    const monthly = annual / 12;
    const hoursPerYear = annual / hourlyWage;
    const futureValue = futureValueMonthly(monthly, years, annualRatePercent);

    totalAnnual += annual;
    if (enabled) {
      activeAnnual += annual;
    } else {
      cutAnnual += annual;
    }

    breakdown.push({
      id: String(raw.id ?? ""),
      name: raw.name.trim() || "無題の出費",
      amount: raw.amount,
      frequency: raw.frequency,
      frequencyLabel: FREQUENCIES[raw.frequency].label,
      enabled,
      annual,
      monthly: Math.round(monthly),
      hoursPerYear,
      duration: formatWorkDuration(hoursPerYear),
      futureValue,
      sharePercent: 0,
    });
  }

  for (const item of breakdown) {
    item.sharePercent = totalAnnual > 0 ? Math.round((item.annual / totalAnnual) * 1000) / 10 : 0;
  }

  breakdown.sort((a, b) => b.annual - a.annual);

  const summarize = annual => {
    const monthly = annual / 12;
    const hoursPerYear = annual / hourlyWage;
    const principalTotal = annual * years;
    const futureValue = futureValueMonthly(monthly, years, annualRatePercent);
    return {
      annual,
      monthly: Math.round(monthly),
      hoursPerYear,
      duration: formatWorkDuration(hoursPerYear),
      principalTotal,
      futureValue,
      investmentGain: futureValue - principalTotal,
    };
  };

  return {
    hourlyWage,
    years,
    annualRatePercent,
    total: summarize(totalAnnual),
    active: summarize(activeAnnual),
    saved: summarize(cutAnnual),
    hasCutItems: cutAnnual > 0,
    breakdown,
  };
}
