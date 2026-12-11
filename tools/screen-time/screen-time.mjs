export const MAX_AGE = 120;
export const MAX_DAILY_HOURS = 16;
export const MAX_HOURLY_WAGE = 1_000_000;
export const MAX_MONTHLY_INCOME = 100_000_000;
export const MAX_MONTHLY_HOURS = 744;

export const SCREEN_PRESETS = [
  { id: "light", label: "控えめ（1時間30分/日）", dailyMinutes: 90, reduceMinutes: 30 },
  { id: "avg", label: "平均的（3時間/日）", dailyMinutes: 180, reduceMinutes: 60 },
  { id: "heavy", label: "多め（4時間30分/日）", dailyMinutes: 270, reduceMinutes: 90 },
  { id: "extreme", label: "ヘビー（6時間/日）", dailyMinutes: 360, reduceMinutes: 120 },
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

export function simulateScreenTime({
  dailyMinutes,
  reduceMinutes = 60,
  currentAge = 28,
  lifeExpectancy = 85,
  awakeHoursPerDay = 16,
  hourlyWage = 1500,
}) {
  if (!inRange(dailyMinutes, 1, MAX_DAILY_HOURS * 60)) return null;
  if (!inRange(reduceMinutes, 0, dailyMinutes)) return null;
  if (!Number.isInteger(currentAge) || !inRange(currentAge, 5, MAX_AGE - 1)) return null;
  if (!Number.isInteger(lifeExpectancy) || !inRange(lifeExpectancy, currentAge + 1, MAX_AGE)) return null;
  if (!inRange(awakeHoursPerDay, 8, 20)) return null;
  if (!inRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;

  const remainingYears = lifeExpectancy - currentAge;
  const remainingDays = remainingYears * 365;
  const dailyHours = dailyMinutes / 60;
  const totalHours = Math.round(dailyHours * remainingDays);
  const fullDays24h = Math.round((totalHours / 24) * 10) / 10;
  const fullYears24h = Math.round((totalHours / (24 * 365)) * 10) / 10;
  const awakeYears = Math.round((totalHours / (awakeHoursPerDay * 365)) * 10) / 10;
  const awakePercent = Math.round((dailyHours / awakeHoursPerDay) * 1000) / 10;

  const freeHoursPerDay = Math.max(0, awakeHoursPerDay - 8);
  const freeTimeSharePercent = freeHoursPerDay > 0
    ? Math.min(100, Math.round((dailyHours / freeHoursPerDay) * 1000) / 10)
    : 100;

  const annualHours = Math.round(dailyHours * 365);
  const recoveredTotalHours = Math.round((reduceMinutes / 60) * remainingDays);
  const recoveredFullDays24h = Math.round((recoveredTotalHours / 24) * 10) / 10;
  const recoveredAwakeYears = Math.round((recoveredTotalHours / (awakeHoursPerDay * 365)) * 10) / 10;

  const booksEquivalent = Math.round(recoveredTotalHours / 5);
  const wageEquivalent = recoveredTotalHours * hourlyWage;
  const totalWageEquivalent = totalHours * hourlyWage;

  return {
    remainingYears,
    dailyMinutes,
    reduceMinutes,
    annualHours,
    totalHours,
    fullDays24h,
    fullYears24h,
    awakeYears,
    awakePercent,
    freeTimeSharePercent,
    recoveredTotalHours,
    recoveredFullDays24h,
    recoveredAwakeYears,
    booksEquivalent,
    wageEquivalent,
    totalWageEquivalent,
  };
}
