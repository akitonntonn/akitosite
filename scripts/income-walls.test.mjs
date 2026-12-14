import test from "node:test";
import assert from "node:assert/strict";
import { checkWalls, parentDeduction } from "../tools/income-walls/walls.mjs";

const wall = (r, id) => r.walls.find(w => w.id === id);

test("住民税119万円・所得税178万円の壁", () => {
  const r = checkWalls({ pay: 1_100_000, role: "self" });
  assert.equal(wall(r, "resident").over, false);
  assert.equal(wall(r, "resident").rest, 90_000);
  assert.equal(wall(r, "income-tax").rest, 680_000);
  assert.equal(checkWalls({ pay: 1_190_001, role: "self" }).walls[0].over, true);
  assert.equal(checkWalls({ pay: 1_780_001, role: "self" }).walls[1].over, true);
  assert.equal(r.walls.length, 2);
});

test("親の扶養控除は給与136万円まで（19〜22歳以外）", () => {
  assert.equal(checkWalls({ pay: 1_360_000, role: "child" }).deduction, 380_000);
  assert.equal(checkWalls({ pay: 1_361_000, role: "child" }).deduction, 0);
});

test("19〜22歳は特定親族特別控除で段階的に減る", () => {
  assert.equal(checkWalls({ pay: 1_590_000, role: "child", age1922: true }).deduction, 630_000); // 所得85万円
  assert.equal(checkWalls({ pay: 1_640_000, role: "child", age1922: true }).deduction, 610_000); // 所得90万円
  assert.equal(checkWalls({ pay: 1_970_000, role: "child", age1922: true }).deduction, 30_000); // 所得123万円
  assert.equal(checkWalls({ pay: 1_971_000, role: "child", age1922: true }).deduction, 0);
  const r = checkWalls({ pay: 1_400_000, role: "child", age1922: true });
  assert.equal(wall(r, "shaho-dependent").limit, 1_500_000);
});

test("配偶者控除・配偶者特別控除", () => {
  assert.equal(parentDeduction({ income: 620_000, role: "spouse" }), 380_000);
  assert.equal(checkWalls({ pay: 1_690_000, role: "spouse" }).deduction, 380_000); // 所得95万円
  assert.equal(checkWalls({ pay: 1_700_000, role: "spouse" }).deduction, 360_000);
  assert.equal(checkWalls({ pay: 2_070_000, role: "spouse" }).deduction, 30_000);
  assert.equal(checkWalls({ pay: 2_080_000, role: "spouse" }).deduction, 0);
  assert.equal(wall(checkWalls({ pay: 1_300_000, role: "spouse" }), "shaho-dependent").over, true);
  assert.equal(wall(checkWalls({ pay: 1_690_000, role: "spouse" }), "tax-dependent").over, false);
  assert.equal(wall(checkWalls({ pay: 1_590_001, role: "child", age1922: true }), "tax-dependent").over, true);
});

test("勤め先の社会保険", () => {
  assert.equal(checkWalls({ pay: 900_000, role: "spouse", weekly20: true, large: true }).shaho.joinNow, true);
  assert.equal(checkWalls({ pay: 900_000, role: "child", weekly20: true, large: true, student: true }).shaho.joinNow, false);
  assert.equal(checkWalls({ pay: 900_000, role: "spouse", weekly20: false, large: true }).shaho.joinNow, false);
});

test("不正な入力はnull", () => {
  assert.equal(checkWalls({ pay: -1, role: "self" }), null);
  assert.equal(checkWalls({ pay: 1.5, role: "self" }), null);
  assert.equal(checkWalls({ pay: 1_000_000, role: "boss" }), null);
});
