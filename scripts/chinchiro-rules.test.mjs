import assert from "node:assert/strict";
import test from "node:test";
import { evaluateRoll } from "../media/chinchiro-rules/roles.mjs";

test("出目の順番によらず、ペアの残りの目と特殊役を判定する", () => {
  const dice = [5, 2, 2];
  assert.equal(evaluateRoll(dice).name, "5の目");
  assert.equal(evaluateRoll([2, 5, 2]).name, "5の目");
  assert.equal(evaluateRoll([2, 2, 5]).name, "5の目");
  assert.equal(evaluateRoll([3, 3, 1]).name, "1の目");
  assert.equal(evaluateRoll([1, 1, 1]).name, "ピンゾロ");
  assert.equal(evaluateRoll([4, 4, 4]).name, "ゾロ目");
  assert.equal(evaluateRoll([5, 6, 4]).name, "シゴロ");
  assert.equal(evaluateRoll([1, 3, 2]).name, "ヒフミ");
  assert.equal(evaluateRoll([1, 3, 5]).name, "目なし");
  assert.deepEqual(dice, [5, 2, 2]);
});

test("全216通りの役の件数が早見表と一致する", () => {
  const counts = new Map();
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
      for (let c = 1; c <= 6; c++) {
        const { name } = evaluateRoll([a, b, c]);
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  assert.equal(counts.size, 11);
  for (const [name, count] of [["ピンゾロ", 1], ["ゾロ目", 5], ["シゴロ", 6], ["ヒフミ", 6], ["目なし", 108]]) {
    assert.equal(counts.get(name), count);
  }
  for (let eye = 1; eye <= 6; eye++) assert.equal(counts.get(`${eye}の目`), 15);
});

test("不正な面や個数を受け付けない", () => {
  for (const dice of [null, [], [1, 2], [1, 2, 3, 4], [0, 1, 2], [1, 2, 7], [1, 2, "3"], [1, 2, 3.5], Array(3)]) {
    assert.equal(evaluateRoll(dice), null);
  }
});
