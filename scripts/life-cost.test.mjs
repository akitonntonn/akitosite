import assert from "node:assert/strict";
import test from "node:test";
import {
  annualizeAmount,
  formatWorkDuration,
  futureValueMonthly,
  resolveHourlyWage,
  simulateLifeCost,
} from "../tools/life-cost/life-cost.mjs";

test("時給直接入力と手取り月収・労働時間からの換算が正しく計算される", () => {
  assert.equal(resolveHourlyWage({ mode: "hourly", hourlyWage: 1800 }), 1800);
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 240000, monthlyHours: 160 }), 1500);
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 250000, monthlyHours: 160 }), 1563);
  assert.equal(resolveHourlyWage({ mode: "hourly", hourlyWage: 0 }), null);
  assert.equal(resolveHourlyWage({ mode: "monthly", monthlyIncome: 250000, monthlyHours: 0 }), null);
});

test("各頻度の年間支出換算が正しく計算される", () => {
  assert.equal(annualizeAmount(500, "daily"), 182500);
  assert.equal(annualizeAmount(600, "weekly3"), 93600);
  assert.equal(annualizeAmount(1490, "monthly"), 17880);
  assert.equal(annualizeAmount(12000, "yearly"), 12000);
  assert.equal(annualizeAmount(-100, "monthly"), null);
  assert.equal(annualizeAmount(500, "unknown"), null);
});

test("複利計算は年利0%で元本一致、年利ありで元本を上回る", () => {
  assert.equal(futureValueMonthly(10000, 10, 0), 1200000);
  const fv5 = futureValueMonthly(10000, 10, 5);
  assert.ok(fv5 > 1550000 && fv5 < 1560000);
  assert.equal(futureValueMonthly(10000, 0, 5), null);
});

test("労働時間フォーマットは時間・分・8時間労働日数を返す", () => {
  assert.deepEqual(formatWorkDuration(16.5), { hours: 16, minutes: 30, workDays: 2.1 });
  assert.deepEqual(formatWorkDuration(0), { hours: 0, minutes: 0, workDays: 0 });
});

test("シミュレーションが継続支出と見直し節約額を正しく分離し、年間支出順に並べる", () => {
  const result = simulateLifeCost({
    hourlyWage: 1500,
    years: 10,
    annualRatePercent: 5,
    items: [
      { id: "a", name: "動画サブスク", amount: 1500, frequency: "monthly", enabled: true },
      { id: "b", name: "カフェラテ", amount: 500, frequency: "daily", enabled: false },
    ],
  });

  assert.equal(result.total.annual, 18000 + 182500);
  assert.equal(result.active.annual, 18000);
  assert.equal(result.saved.annual, 182500);
  assert.equal(result.hasCutItems, true);
  assert.equal(result.active.duration.hours, 12);
  assert.equal(result.breakdown[0].name, "カフェラテ");
  assert.equal(result.breakdown[1].name, "動画サブスク");
  assert.equal(result.breakdown[0].sharePercent + result.breakdown[1].sharePercent, 100);
});

test("不正な入力はnullを返す", () => {
  assert.equal(
    simulateLifeCost({
      hourlyWage: -100,
      years: 10,
      annualRatePercent: 5,
      items: [],
    }),
    null,
  );
  assert.equal(
    simulateLifeCost({
      hourlyWage: 1500,
      years: 10,
      annualRatePercent: 5,
      items: [{ name: "不正", amount: 12.5, frequency: "monthly" }],
    }),
    null,
  );
});
