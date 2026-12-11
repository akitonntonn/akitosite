import assert from "node:assert/strict";
import test from "node:test";
import { compareCookVsOut, resolveHourlyWage } from "../tools/cook-vs-out/cook-vs-out.mjs";

test("自炊と外食の時間込み比較・時給換算・損益分岐点が正しい", () => {
  assert.equal(resolveHourlyWage({ mode: "hourly", hourlyWage: 1500 }), 1500);

  // Cook: 400円 + 25分(625円) = 1025円
  // Out: 750円 + 5分(125円) = 875円 -> 時給1500円なら外食が150円得
  const res = compareCookVsOut({
    cookCost: 400,
    cookMinutes: 25,
    outCost: 750,
    outMinutes: 5,
    mealsPerWeek: 5,
    hourlyWage: 1500,
  });

  assert.equal(res.cook.effectivePerMeal, 1025);
  assert.equal(res.out.effectivePerMeal, 875);
  assert.equal(res.winner, "out");
  assert.equal(res.impliedCookHourlyWage, 1050); // 350円 / (20/60)h = 1050円/h
  assert.equal(res.breakEvenOutCost, 900); // 400 + (20/60)*1500 = 900円
});

test("デリバリーなど高額な場合は自炊が有利になる", () => {
  const res = compareCookVsOut({
    cookCost: 500,
    cookMinutes: 35,
    outCost: 2000,
    outMinutes: 0,
    mealsPerWeek: 3,
    hourlyWage: 1500,
  });

  assert.equal(res.winner, "cook");
  assert.ok(res.impliedCookHourlyWage > 2500);
});

test("不正な入力はnullを返す", () => {
  assert.equal(compareCookVsOut({ cookCost: -1, cookMinutes: 20, outCost: 800, outMinutes: 10 }), null);
  assert.equal(compareCookVsOut({ cookCost: 400, cookMinutes: 20, outCost: 800, outMinutes: 10, mealsPerWeek: 0 }), null);
});
