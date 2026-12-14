// 会社員の手取りの目安。2026年度の社会保険料率（協会けんぽ全国平均など）と令和8・9年分の税制。
// 賞与なし・毎月同じ給与・独身・扶養なしを想定する。
import { salaryIncome, taxes } from "../tax-saving/tax.mjs";

export const RATES = {
  health: 9.90, // 協会けんぽ 全国平均（%・労使合計）
  nursing: 1.62, // 介護保険（40〜64歳）
  childSupport: 0.23, // 子ども・子育て支援金
  pension: 18.30, // 厚生年金
  employment: 0.50, // 雇用保険（労働者負担・一般の事業）
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
// 毎月の本人負担（50銭以下切り捨て、50銭超切り上げ）
const share = (base, rate) => Math.round(base * rate / 200 - 0.01);

export function takeHome({ pay, age40 = false, healthRate = RATES.health }) {
  if (!Number.isInteger(pay) || pay < 0 || pay > 100_000_000
    || !Number.isFinite(healthRate) || healthRate < 5 || healthRate > 15) return null;
  const monthly = pay / 12;
  const healthBase = clamp(Math.round(monthly), 58_000, 1_390_000);
  const pensionBase = clamp(Math.round(monthly), 88_000, 650_000);
  const insured = pay > 0;
  const month = {
    health: insured ? share(healthBase, healthRate + (age40 ? RATES.nursing : 0)) : 0,
    childSupport: insured ? share(healthBase, RATES.childSupport) : 0,
    pension: insured ? share(pensionBase, RATES.pension) : 0,
  };
  const social = {
    health: month.health * 12,
    childSupport: month.childSupport * 12,
    pension: month.pension * 12,
    employment: Math.round(pay * RATES.employment / 100),
  };
  const socialTotal = social.health + social.childSupport + social.pension + social.employment;
  const income = salaryIncome(pay);
  const tax = taxes(income, socialTotal);
  const perCapita = income > 450_000 ? 5_000 : 0; // 住民税の均等割（森林環境税を含む）
  const resident = tax.resident + perCapita;
  const net = pay - socialTotal - tax.income - resident;
  return {
    pay, social, socialTotal, incomeTax: tax.income, resident, net,
    monthly: Math.floor(net / 12),
    ratio: pay ? Math.round(net / pay * 1000) / 10 : 0,
  };
}
