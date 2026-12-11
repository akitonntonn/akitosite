import assert from "node:assert/strict";
import test from "node:test";
import { compareCommutePlans, resolveHourlyWage } from "../tools/commute-cost/commute-cost.mjs";

test("時給の解決と通勤時間・家賃の実質比較が正しい", () => {
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 240000, monthlyHours: 160 }), 1500);

  const res = compareCommutePlans({
    near: { name: "職場近く", rent: 110000, commuteMinutes: 15, transport: 0 },
    far: { name: "郊外", rent: 75000, commuteMinutes: 55, transport: 0 },
    workDaysPerMonth: 20,
    hourlyWage: 1500,
    years: 3,
  });

  // near: 30min/day * 20 = 10h/mo (15,000円), cash 110,000 -> effective 125,000
  // far: 110min/day * 20 = 36.666h/mo (~55,000円), cash 75,000 -> effective 130,000
  assert.equal(res.near.monthlyCommuteHours, 10);
  assert.equal(res.near.monthlyEffectiveCost, 125000);
  assert.equal(res.far.monthlyEffectiveCost, 130000);
  assert.equal(res.winner, "near");
  assert.equal(res.effectiveDiffMonthly, 5000);
  assert.equal(res.breakEvenRentDiffMonthly, 40000);
  assert.equal(res.savedHoursAnnual, 320);
});

test("時給が低い場合は郊外が有利になる", () => {
  const res = compareCommutePlans({
    near: { name: "職場近く", rent: 120000, commuteMinutes: 15, transport: 0 },
    far: { name: "郊外", rent: 70000, commuteMinutes: 45, transport: 0 },
    workDaysPerMonth: 20,
    hourlyWage: 1000,
    years: 1,
  });

  // near time = 10h * 1000 = 10k -> 130k
  // far time = 30h * 1000 = 30k -> 100k
  assert.equal(res.winner, "far");
  assert.equal(res.effectiveDiffMonthly, -30000);
});

test("不正な入力はnullを返す", () => {
  const valid = { name: "A", rent: 80000, commuteMinutes: 20, transport: 0 };
  assert.equal(compareCommutePlans({ near: valid, far: valid, workDaysPerMonth: 0 }), null);
  assert.equal(compareCommutePlans({ near: { ...valid, rent: -1 }, far: valid }), null);
  assert.equal(compareCommutePlans({ near: valid, far: { ...valid, commuteMinutes: 300 } }), null);
});
