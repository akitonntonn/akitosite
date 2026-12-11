export const MAX_COST = 1_000_000;
export const MAX_MINUTES = 360;
export const MAX_HOURLY_WAGE = 1_000_000;
export const MAX_MONTHLY_INCOME = 100_000_000;
export const MAX_MONTHLY_HOURS = 744;

export const COOK_PRESETS = [
  {
    id: "quick_vs_bento",
    label: "時短自炊（400円/25分）vs コンビニ弁当（750円/5分）",
    cook: { cost: 400, minutes: 25 },
    out: { cost: 750, minutes: 5 },
    mealsPerWeek: 5,
  },
  {
    id: "proper_vs_lunch",
    label: "しっかり自炊（600円/55分）vs 外食定食（1,150円/15分）",
    cook: { cost: 600, minutes: 55 },
    out: { cost: 1150, minutes: 15 },
    mealsPerWeek: 5,
  },
  {
    id: "cook_vs_delivery",
    label: "平日自炊（500円/35分）vs デリバリー（2,000円/0分）",
    cook: { cost: 500, minutes: 35 },
    out: { cost: 2000, minutes: 0 },
    mealsPerWeek: 3,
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

export function compareCookVsOut({
  cookCost,
  cookMinutes,
  outCost,
  outMinutes,
  mealsPerWeek = 5,
  hourlyWage = 1500,
}) {
  if (!Number.isInteger(cookCost) || !inRange(cookCost, 0, MAX_COST)) return null;
  if (!Number.isInteger(outCost) || !inRange(outCost, 0, MAX_COST)) return null;
  if (!Number.isInteger(cookMinutes) || !inRange(cookMinutes, 0, MAX_MINUTES)) return null;
  if (!Number.isInteger(outMinutes) || !inRange(outMinutes, 0, MAX_MINUTES)) return null;
  if (!Number.isInteger(mealsPerWeek) || !inRange(mealsPerWeek, 1, 21)) return null;
  if (!inRange(hourlyWage, 1, MAX_HOURLY_WAGE)) return null;

  const cookTimeValue = Math.round((cookMinutes / 60) * hourlyWage);
  const outTimeValue = Math.round((outMinutes / 60) * hourlyWage);

  const cookEffectivePerMeal = cookCost + cookTimeValue;
  const outEffectivePerMeal = outCost + outTimeValue;
  const diffPerMeal = outEffectivePerMeal - cookEffectivePerMeal;

  const annualMeals = mealsPerWeek * 52;
  const annualCashSavedByCook = (outCost - cookCost) * annualMeals;
  const annualMinutesDiff = (cookMinutes - outMinutes) * annualMeals;
  const annualHoursDiff = Math.round((annualMinutesDiff / 60) * 10) / 10;
  const annualEffectiveDiff = diffPerMeal * annualMeals;

  // Implied hourly wage earned by cooking when cooking takes longer and costs less cash
  const minutesExtraForCook = cookMinutes - outMinutes;
  const impliedCookHourlyWage = minutesExtraForCook > 0
    ? Math.round(((outCost - cookCost) / minutesExtraForCook) * 60)
    : null;

  // Use the same rounded time values as the per-meal comparison.
  const breakEvenOutCost = cookEffectivePerMeal - outTimeValue;

  let winner = "even";
  if (diffPerMeal > 0) winner = "cook";
  if (diffPerMeal < 0) winner = "out";

  return {
    hourlyWage,
    mealsPerWeek,
    annualMeals,
    cook: {
      cost: cookCost,
      minutes: cookMinutes,
      timeValue: cookTimeValue,
      effectivePerMeal: cookEffectivePerMeal,
    },
    out: {
      cost: outCost,
      minutes: outMinutes,
      timeValue: outTimeValue,
      effectivePerMeal: outEffectivePerMeal,
    },
    winner,
    diffPerMeal,
    annualCashSavedByCook,
    annualHoursDiff,
    annualEffectiveDiff,
    impliedCookHourlyWage,
    breakEvenOutCost,
  };
}
