import assert from "node:assert/strict";
import test from "node:test";
import { calculateFreelanceTarget } from "../tools/freelance-rate/freelance-rate.mjs";

test("会社員手取り相当のフリーランス必要売上・必要時間単価を逆算できる", () => {
  const res = calculateFreelanceTarget({
    monthlyTakeHome: 300000,
    annualBonusTakeHome: 600000, // 4,200,000円/年
    monthlyExpenses: 30000, // 360,000円/年
    taxAndInsuranceRate: 30, // 4,200,000 / 0.7 = 6,000,000 + 360,000 = 6,360,000
    billableHoursPerMonth: 120,
    bufferRate: 0,
  });

  assert.equal(res.targetAnnualTakeHome, 4200000);
  assert.equal(res.requiredAnnualRevenue, 6360000);
  assert.equal(res.requiredMonthlyRevenue, 530000);
  assert.equal(res.requiredHourlyRate, 4417);
  assert.ok(res.multiplier > 1.8);
});

test("バッファ率を加算すると必要売上が増える", () => {
  const noBuf = calculateFreelanceTarget({ monthlyTakeHome: 250000, bufferRate: 0 });
  const withBuf = calculateFreelanceTarget({ monthlyTakeHome: 250000, bufferRate: 20 });
  assert.ok(withBuf.requiredAnnualRevenue > noBuf.requiredAnnualRevenue);
});

test("範囲外の入力はnullを返す", () => {
  assert.equal(calculateFreelanceTarget({ monthlyTakeHome: 10000 }), null);
  assert.equal(calculateFreelanceTarget({ monthlyTakeHome: 250000, taxAndInsuranceRate: 80 }), null);
  assert.equal(calculateFreelanceTarget({ monthlyTakeHome: 250000, billableHoursPerMonth: 10 }), null);
});
