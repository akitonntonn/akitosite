// 令和8・9年分（2026・2027年）の所得税と、その所得に対する個人住民税の目安。
// 独身・扶養なし、所得は給与または事業所得のみを想定する。
const floorTo = (value, unit) => Math.floor(value / unit) * unit;
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

// 給与所得（令和8・9年分。収入219.1万円未満は最低保障74万円の特例、660万円未満は4,000円単位の表）
export function salaryIncome(pay) {
  if (pay < 2_191_000) return Math.max(0, pay - 740_000);
  if (pay < 2_193_000) return 1_451_000;
  if (pay < 2_196_000) return 1_453_000;
  if (pay < 2_200_000) return 1_456_000;
  if (pay < 6_600_000) {
    const a = floorTo(pay, 4000);
    return pay < 3_600_000 ? a * 7 / 10 - 80_000 : a * 8 / 10 - 440_000;
  }
  if (pay < 8_500_000) return floorTo(pay * 9 / 10, 1) - 1_100_000;
  return pay - 1_950_000;
}

// 所得税の基礎控除（令和8・9年分）
export function basicDeduction(total) {
  if (total <= 4_890_000) return 1_040_000;
  if (total <= 6_550_000) return 670_000;
  if (total <= 23_500_000) return 620_000;
  if (total <= 24_000_000) return 480_000;
  if (total <= 24_500_000) return 320_000;
  if (total <= 25_000_000) return 160_000;
  return 0;
}

// 住民税の基礎控除（据え置き）
function residentBasic(total) {
  if (total <= 24_000_000) return 430_000;
  if (total <= 24_500_000) return 290_000;
  if (total <= 25_000_000) return 150_000;
  return 0;
}

const BRACKETS = [
  [1_949_000, 0.05, 0], [3_299_000, 0.10, 97_500], [6_949_000, 0.20, 427_500],
  [8_999_000, 0.23, 636_000], [17_999_000, 0.33, 1_536_000], [39_999_000, 0.40, 2_796_000],
  [Infinity, 0.45, 4_796_000],
];

export function incomeTaxRate(taxable) {
  return BRACKETS.find(([limit]) => taxable <= limit)[1];
}

// 所得から税額を出す。deductions は所得税・住民税に共通の所得控除（社会保険料・iDeCo・医療費など）
export function taxes(total, deductions) {
  const taxable = Math.max(0, floorTo(total - deductions - basicDeduction(total), 1000));
  const [, rate, minus] = BRACKETS.find(([limit]) => taxable <= limit);
  const income = floorTo(Math.max(0, Math.round(taxable * rate) - minus) * 1.021, 100);

  let resident = 0;
  const residentTaxable = Math.max(0, floorTo(total - deductions - residentBasic(total), 1000));
  if (total > 450_000) {
    const adjust = total > 25_000_000 ? 0
      : residentTaxable <= 2_000_000 ? Math.min(50_000, residentTaxable) * 5 / 100 : 2_500;
    resident = floorTo(Math.max(0, residentTaxable / 10 - adjust), 100);
  }
  return { taxable, rate: taxable > 0 ? rate : 0, income, resident, total: income + resident };
}

// ふるさと納税で自己負担2,000円に収まる寄付額の目安（1,000円未満切り捨て）
export function furusatoLimit({ resident, rate }) {
  if (resident <= 0) return 0;
  return floorTo(resident * 0.2 / (0.9 - rate * 1.021) + 2000, 1000);
}

const BLUE = { white: 0, blue10: 100_000, blue65: 650_000 };

export function simulate(input) {
  const { work, amount, social, other = 0, ideco = 0, kyosai = 0, medical = 0, blue = "white" } = input;
  if (!["employee", "freelance"].includes(work) || !isInt(amount, 1, 1_000_000_000)
    || !isInt(social, 0, 100_000_000) || !isInt(other, 0, 100_000_000)
    || !isInt(ideco, 0, 75_000) || !isInt(kyosai, 0, 70_000) || !isInt(medical, 0, 100_000_000)
    || !(blue in BLUE) || (work === "employee" && kyosai > 0)) return null;

  const blueNow = work === "freelance" ? Math.min(BLUE[blue], amount) : 0;
  const incomeWith = blueDeduction => work === "employee" ? salaryIncome(amount) : Math.max(0, amount - blueDeduction);
  const medicalDeduction = total => Math.min(2_000_000, Math.max(0, medical - Math.min(100_000, Math.floor(total * 5 / 100))));
  const run = ({ blueDeduction = blueNow, idecoYear = 0, kyosaiYear = 0, useMedical = false } = {}) => {
    const total = incomeWith(blueDeduction);
    return taxes(total, social + other + idecoYear + kyosaiYear + (useMedical ? medicalDeduction(total) : 0));
  };

  const now = run();
  const measures = [];
  const add = (id, label, after, note) => measures.push({ id, label, saving: now.total - after.total, income: now.income - after.income, resident: now.resident - after.resident, note });
  if (ideco) add("ideco", `iDeCo 月${ideco.toLocaleString("ja-JP")}円`, run({ idecoYear: ideco * 12 }), ideco * 12);
  if (kyosai) add("kyosai", `小規模企業共済 月${kyosai.toLocaleString("ja-JP")}円`, run({ kyosaiYear: kyosai * 12 }), kyosai * 12);
  if (medical) add("medical", "医療費控除", run({ useMedical: true }), medicalDeduction(incomeWith(blueNow)));
  if (work === "freelance" && blueNow < BLUE.blue65) {
    const deduction = Math.min(BLUE.blue65, amount);
    add("blue65", "青色申告 65万円控除", run({ blueDeduction: deduction }), deduction);
  }
  const best = { blueDeduction: work === "freelance" ? Math.min(BLUE.blue65, amount) : 0, idecoYear: ideco * 12, kyosaiYear: kyosai * 12, useMedical: medical > 0 };
  const all = run(best);
  return {
    now,
    measures,
    all: { ...all, saving: now.total - all.total },
    furusato: furusatoLimit(now),
    furusatoAfter: furusatoLimit(all),
  };
}
