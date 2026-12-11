export const MAX_RENT = 10_000_000;
export const MAX_COMMUTE_MINUTES = 240;
export const MAX_TRANSPORT = 1_000_000;
export const MAX_WORK_DAYS = 31;
export const MAX_HOURLY_WAGE = 1_000_000;
export const MAX_MONTHLY_INCOME = 100_000_000;
export const MAX_MONTHLY_HOURS = 744;

export const COMMUTE_PRESETS = [
  {
    id: "tokyo",
    label: "都心 vs 郊外（家賃差3.5万 / 片道40分差）",
    near: { name: "職場近く（都心）", rent: 110000, commuteMinutes: 15, transport: 0 },
    far: { name: "郊外（乗り換えあり）", rent: 75000, commuteMinutes: 55, transport: 0 },
    workDaysPerMonth: 20,
  },
  {
    id: "osaka",
    label: "大阪中心部 vs 郊外（家賃差2.5万 / 片道35分差）",
    near: { name: "職場近く（市内中心）", rent: 85000, commuteMinutes: 15, transport: 0 },
    far: { name: "郊外（電車通勤）", rent: 60000, commuteMinutes: 50, transport: 0 },
    workDaysPerMonth: 20,
  },
  {
    id: "walk_vs_bus",
    label: "徒歩圏内 vs バス併用（家賃差2.2万 / 自腹交通費あり）",
    near: { name: "徒歩・自転車圏内", rent: 90000, commuteMinutes: 15, transport: 0 },
    far: { name: "少し離れた駅＋バス", rent: 68000, commuteMinutes: 55, transport: 6000 },
    workDaysPerMonth: 20,
  },
];

function inRange(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function resolveHourlyWage({ mode = "hourly", hourlyWage, monthlyIncome, monthlyHours }) {
  if (mode === "monthly") {
    if (!inRange(monthlyIncome, 1, MAX_MONTHLY_INCOME)) return null;
    if (!inRange(monthlyHours, 1, MAX_MONTHLY_HOURS)) return null;
    return Math.round(monthlyIncome / monthlyHours);
  }
  if (mode === "hourly") {
    if (!inRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
    return Math.round(hourlyWage);
  }
  return null;
}

function evaluatePlan(plan, { workDaysPerMonth, hourlyWage, years }) {
  if (!plan || typeof plan.name !== "string") return null;
  if (!Number.isInteger(plan.rent) || !inRange(plan.rent, 0, MAX_RENT)) return null;
  if (!Number.isInteger(plan.commuteMinutes) || !inRange(plan.commuteMinutes, 0, MAX_COMMUTE_MINUTES)) return null;
  if (!Number.isInteger(plan.transport) || !inRange(plan.transport, 0, MAX_TRANSPORT)) return null;

  const monthlyCommuteHours = (plan.commuteMinutes * 2 * workDaysPerMonth) / 60;
  const annualCommuteHours = monthlyCommuteHours * 12;
  const periodCommuteHours = annualCommuteHours * years;

  const monthlyCashCost = plan.rent + plan.transport;
  const annualCashCost = monthlyCashCost * 12;
  const periodCashCost = annualCashCost * years;

  const monthlyTimeValue = Math.round(monthlyCommuteHours * hourlyWage);
  const annualTimeValue = Math.round(annualCommuteHours * hourlyWage);
  const periodTimeValue = Math.round(periodCommuteHours * hourlyWage);

  return {
    name: plan.name.trim() || "プラン",
    rent: plan.rent,
    commuteMinutes: plan.commuteMinutes,
    transport: plan.transport,
    monthlyCommuteHours: Math.round(monthlyCommuteHours * 10) / 10,
    annualCommuteHours: Math.round(annualCommuteHours * 10) / 10,
    annualFullDays: Math.round((annualCommuteHours / 24) * 10) / 10,
    annualWorkDays: Math.round((annualCommuteHours / 8) * 10) / 10,
    monthlyCashCost,
    annualCashCost,
    periodCashCost,
    monthlyTimeValue,
    annualTimeValue,
    periodTimeValue,
    monthlyEffectiveCost: monthlyCashCost + monthlyTimeValue,
    annualEffectiveCost: annualCashCost + annualTimeValue,
    periodEffectiveCost: periodCashCost + periodTimeValue,
    periodCommuteHours: Math.round(periodCommuteHours * 10) / 10,
  };
}

export function compareCommutePlans({
  near,
  far,
  workDaysPerMonth = 20,
  hourlyWage = 1500,
  years = 3,
}) {
  if (!Number.isInteger(workDaysPerMonth) || !inRange(workDaysPerMonth, 1, MAX_WORK_DAYS)) return null;
  if (!inRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;
  if (!Number.isInteger(years) || !inRange(years, 1, 30)) return null;

  const planA = evaluatePlan(near, { workDaysPerMonth, hourlyWage, years });
  const planB = evaluatePlan(far, { workDaysPerMonth, hourlyWage, years });
  if (!planA || !planB) return null;

  const effectiveDiffAnnual = planB.annualEffectiveCost - planA.annualEffectiveCost;
  const effectiveDiffMonthly = planB.monthlyEffectiveCost - planA.monthlyEffectiveCost;
  const effectiveDiffPeriod = planB.periodEffectiveCost - planA.periodEffectiveCost;

  const savedHoursAnnual = Math.round((planB.annualCommuteHours - planA.annualCommuteHours) * 10) / 10;
  const savedHoursPeriod = Math.round((planB.periodCommuteHours - planA.periodCommuteHours) * 10) / 10;
  const savedWorkDaysAnnual = Math.round((savedHoursAnnual / 8) * 10) / 10;
  const savedFullDaysAnnual = Math.round((savedHoursAnnual / 24) * 10) / 10;

  const cashDiffMonthly = planA.monthlyCashCost - planB.monthlyCashCost;
  const timeValueDiffMonthly = planB.monthlyTimeValue - planA.monthlyTimeValue;
  const breakEvenRentDiffMonthly = Math.max(0, timeValueDiffMonthly + (planB.transport - planA.transport));

  let winner = "even";
  if (effectiveDiffMonthly > 0) winner = "near";
  if (effectiveDiffMonthly < 0) winner = "far";

  return {
    hourlyWage,
    workDaysPerMonth,
    years,
    near: planA,
    far: planB,
    winner,
    effectiveDiffMonthly,
    effectiveDiffAnnual,
    effectiveDiffPeriod,
    savedHoursAnnual,
    savedHoursPeriod,
    savedWorkDaysAnnual,
    savedFullDaysAnnual,
    cashDiffMonthly,
    timeValueDiffMonthly,
    breakEvenRentDiffMonthly,
  };
}
