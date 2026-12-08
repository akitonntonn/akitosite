import assert from "node:assert/strict";
import test from "node:test";
import { calculateDrinkCost } from "../tools/drink-cost/calculation.mjs";

const example = { price: 2400, volume: 700, pour: 30, loss: 0, extra: 30, sale: 800, target: 20 };

test("1杯の原価・現行原価率・目標売価を計算する", () => {
  const cost = calculateDrinkCost(example);
  assert.equal(cost.servingCost.toFixed(2), "132.86");
  assert.equal(cost.costRate.toFixed(2), "16.61");
  assert.equal(cost.targetPrice, 665);
});

test("ロス、副材料、赤字の試算を反映する", () => {
  const cost = calculateDrinkCost({ price: 2700, volume: 600, pour: 54, loss: 10, extra: 80, sale: 300, target: 35 });
  assert.equal(cost.servingCost, 350);
  assert.equal(cost.costRate.toFixed(2), "116.67");
  assert.equal(cost.targetPrice, 1000);
});

test("ロス後の容量を超える使用量を拒否し、容量ぴったりを受け付ける", () => {
  assert.equal(calculateDrinkCost({ ...example, volume: 100, loss: 90, pour: 10.1 }), null);
  assert.ok(calculateDrinkCost({ ...example, volume: 100, loss: 90, pour: 10 }));
  assert.ok(calculateDrinkCost({ ...example, volume: 100, loss: 99, pour: 1 }));
});

test("1円未満の接近値でも、目標原価率を満たす売価まで切り上げる", () => {
  assert.equal(calculateDrinkCost({ ...example, price: 799, volume: 100, pour: 10, extra: 0 }).targetPrice, 400);
  assert.equal(calculateDrinkCost({ ...example, price: 801, volume: 100, pour: 10, extra: 0 }).targetPrice, 401);
});
