import assert from "node:assert/strict";
import test from "node:test";
import { calculateBudget, MAX_COURSE, MAX_EXTRAS, MAX_GUESTS } from "../tools/party-budget/budget.mjs";

const example = { guests: 10, course: 4000, extras: 2500, unit: 100 };
const amounts = ({ payers, total, fee, remainder }) => [payers, total, fee, remainder];

test("コース代×人数と固定費から予算を算出し、会費の端数を切り上げる", () => {
  const plans = calculateBudget(example);
  assert.equal(plans.length, 1);
  assert.deepEqual(amounts(plans[0]), [10, 42500, 4300, 500]);
});

test("欠席分の請求がない場合と全額の場合を、同じ出席人数で比較する", () => {
  assert.deepEqual(calculateBudget({ ...example, absent: 2 }).map(amounts), [
    [10, 42500, 4300, 500],
    [8, 34500, 4400, 700],
    [8, 42500, 5400, 700],
  ]);
});

test("切り上げで不足を出さず、金額が0円や最多人数でも計算する", () => {
  assert.deepEqual(amounts(calculateBudget({ guests: 2, course: 0, unit: 500 })[0]), [2, 0, 0, 0]);
  for (const unit of [1, 100, 500]) {
    for (const plan of calculateBudget({ guests: MAX_GUESTS, course: MAX_COURSE, extras: MAX_EXTRAS - 1, absent: MAX_GUESTS - 1, unit })) {
      assert.equal(plan.fee % unit, 0);
      assert.equal(plan.fee * plan.payers, plan.total + plan.remainder);
      assert.ok(plan.remainder >= 0 && plan.remainder < plan.payers * unit);
    }
  }
});

test("金額の負数・小数と、出席者がいない条件は拒否する", () => {
  for (const input of [
    { guests: 1 }, { guests: MAX_GUESTS + 1 }, { course: -1 }, { course: 22.5 },
    { extras: MAX_EXTRAS + 1 }, { absent: 10 }, { absent: -1 }, { unit: 50 }, { unit: "1" },
  ]) assert.equal(calculateBudget({ ...example, ...input }), null);
});

test("提示されたキャンセル料を欠席人数分だけ加え、出席者で負担する", () => {
  const plans = calculateBudget({ ...example, absent: 2, cancellationFee: 2000 });
  assert.equal(plans.length, 4);
  assert.deepEqual(amounts(plans[3]), [8, 38500, 4900, 700]);
});

test("欠席なしや、既存条件と同額の場合は比較を重複表示しない", () => {
  assert.equal(calculateBudget({ ...example, cancellationFee: 2000 }).length, 1);
  for (const cancellationFee of [0, example.course]) {
    assert.equal(calculateBudget({ ...example, absent: 2, cancellationFee }).length, 3);
  }
  for (const cancellationFee of [-1, 1.5, MAX_COURSE + 1]) {
    assert.equal(calculateBudget({ ...example, absent: 2, cancellationFee }), null);
  }
});
