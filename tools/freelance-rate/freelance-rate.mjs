export const MAX_TAKE_HOME = 100_000_000;
export const MAX_EXPENSE = 10_000_000;

export const FREELANCE_PRESETS = [
  {
    id: "junior",
    label: "手取り月25万・賞与なし相当",
    monthlyTakeHome: 250000,
    annualBonusTakeHome: 0,
    monthlyExpenses: 25000,
    taxAndInsuranceRate: 26,
    billableHoursPerMonth: 120,
    bufferRate: 15,
  },
  {
    id: "mid",
    label: "手取り月30万＋賞与年60万相当",
    monthlyTakeHome: 300000,
    annualBonusTakeHome: 600000,
    monthlyExpenses: 35000,
    taxAndInsuranceRate: 28,
    billableHoursPerMonth: 120,
    bufferRate: 15,
  },
  {
    id: "senior",
    label: "手取り月40万＋賞与年100万相当",
    monthlyTakeHome: 400000,
    annualBonusTakeHome: 1000000,
    monthlyExpenses: 50000,
    taxAndInsuranceRate: 32,
    billableHoursPerMonth: 115,
    bufferRate: 20,
  },
];

function inRange(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Calculate required freelance revenue and hourly/daily rates to match employee take-home pay.
 */
export function calculateFreelanceTarget({
  monthlyTakeHome,
  annualBonusTakeHome = 0,
  monthlyExpenses = 30000,
  taxAndInsuranceRate = 28,
  billableHoursPerMonth = 120,
  bufferRate = 15,
}) {
  if (!Number.isInteger(monthlyTakeHome) || !inRange(monthlyTakeHome, 50000, MAX_TAKE_HOME)) return null;
  if (!Number.isInteger(annualBonusTakeHome) || !inRange(annualBonusTakeHome, 0, MAX_TAKE_HOME)) return null;
  if (!Number.isInteger(monthlyExpenses) || !inRange(monthlyExpenses, 0, MAX_EXPENSE)) return null;
  if (!inRange(taxAndInsuranceRate, 5, 55)) return null;
  if (!Number.isInteger(billableHoursPerMonth) || !inRange(billableHoursPerMonth, 20, 300)) return null;
  if (!inRange(bufferRate, 0, 40)) return null;

  const targetAnnualTakeHome = monthlyTakeHome * 12 + annualBonusTakeHome;
  const annualExpenses = monthlyExpenses * 12;

  // Before buffer: (revenue - annualExpenses) * (1 - taxRate) = targetAnnualTakeHome
  const keepRatio = 1 - taxAndInsuranceRate / 100;
  const requiredProfitBeforeTax = targetAnnualTakeHome / keepRatio;
  const baseAnnualRevenue = requiredProfitBeforeTax + annualExpenses;

  // Add safety buffer for non-paid sick days, slow months, paid-leave equivalent
  const requiredAnnualRevenue = Math.round(baseAnnualRevenue * (1 + bufferRate / 100));
  const requiredMonthlyRevenue = Math.round(requiredAnnualRevenue / 12);
  const requiredHourlyRate = Math.round(requiredMonthlyRevenue / billableHoursPerMonth);
  const requiredDailyRate = requiredHourlyRate * 8;

  // Compare against employee nominal take-home hourly wage (~160h/mo)
  const employeeEffectiveHourly = Math.round(targetAnnualTakeHome / (160 * 12));
  const multiplier = Math.round((requiredHourlyRate / employeeEffectiveHourly) * 100) / 100;

  const annualTaxAndInsurance = Math.round(requiredProfitBeforeTax - targetAnnualTakeHome);
  const annualBuffer = Math.max(0, requiredAnnualRevenue - Math.round(baseAnnualRevenue));

  return {
    targetAnnualTakeHome,
    targetMonthlyTakeHomeEquivalent: Math.round(targetAnnualTakeHome / 12),
    annualExpenses,
    annualTaxAndInsurance,
    annualBuffer,
    requiredAnnualRevenue,
    requiredMonthlyRevenue,
    requiredHourlyRate,
    requiredDailyRate,
    employeeEffectiveHourly,
    multiplier,
    billableHoursPerMonth,
  };
}
