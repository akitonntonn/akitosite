import assert from "node:assert/strict";
import test from "node:test";
import { resolveHourlyWage, simulateScreenTime } from "../tools/screen-time/screen-time.mjs";

test("時給換算と残り人生のスマホ合計時間・削減効果が正しく計算される", () => {
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 240000, monthlyHours: 160 }), 1500);

  const res = simulateScreenTime({
    dailyMinutes: 180, // 3h/day
    reduceMinutes: 60, // -1h/day
    currentAge: 30,
    lifeExpectancy: 80, // 50 years = 18,250 days
    awakeHoursPerDay: 16,
    hourlyWage: 1500,
  });

  assert.equal(res.remainingYears, 50);
  assert.equal(res.annualHours, 1095);
  assert.equal(res.totalHours, 54750);
  assert.equal(res.recoveredTotalHours, 18250);
  assert.equal(res.booksEquivalent, 3650);
  assert.equal(res.awakePercent, 18.8);
});

test("年齢や時間の範囲外はnullを返す", () => {
  assert.equal(simulateScreenTime({ dailyMinutes: 0 }), null);
  assert.equal(simulateScreenTime({ dailyMinutes: 120, reduceMinutes: 150 }), null);
  assert.equal(simulateScreenTime({ dailyMinutes: 120, currentAge: 85, lifeExpectancy: 85 }), null);
});
