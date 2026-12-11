import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluatePurchase,
  formatWorkDuration,
  futureValueLumpSum,
  resolveHourlyWage,
} from "../tools/worth-buying/worth-buying.mjs";

test("時給換算と労働時間の算出が正しい", () => {
  assert.equal(resolveHourlyWage({ mode: "hourly", hourlyWage: 1500 }), 1500);
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 300000, monthlyHours: 160 }), 1875);
  assert.deepEqual(formatWorkDuration(100), { hours: 100, minutes: 0, workDays: 12.5 });
});

test("一括複利の将来価値が計算される", () => {
  assert.equal(futureValueLumpSum(100000, 10, 0), 100000);
  const fv = futureValueLumpSum(100000, 10, 5);
  assert.equal(fv, 162889);
});

test("毎日使う高耐久品のコスパ判定と1回あたり単価が正しい", () => {
  const res = evaluatePurchase({
    name: "最新スマホ",
    price: 150000,
    frequency: "daily",
    useYears: 3,
    hourlyWage: 1500,
    investYears: 10,
    annualRatePercent: 5,
  });

  assert.equal(res.laborDuration.hours, 100);
  assert.equal(res.laborDuration.workDays, 12.5);
  assert.equal(res.totalUses, 1095);
  assert.equal(res.costPerUse, 137);
  assert.equal(res.verdictTone, "good");
});

test("1回きりの高額出費は保留推奨・単回計算になる", () => {
  const res = evaluatePurchase({
    name: "海外旅行",
    price: 200000,
    frequency: "once",
    useYears: 1,
    hourlyWage: 1500,
  });

  assert.equal(res.totalUses, 1);
  assert.equal(res.costPerUse, 200000);
  assert.equal(res.verdictTone, "caution");
});

test("不正な入力はnullを返す", () => {
  assert.equal(evaluatePurchase({ price: 0, hourlyWage: 1500 }), null);
  assert.equal(evaluatePurchase({ price: 1000.5, hourlyWage: 1500 }), null);
  assert.equal(evaluatePurchase({ price: 10000, hourlyWage: 0 }), null);
  assert.equal(evaluatePurchase({ price: 10000, frequency: "invalid", hourlyWage: 1500 }), null);
});
