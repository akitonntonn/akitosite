import assert from "node:assert/strict";
import test from "node:test";
import { handoffHash, readHandoff } from "../tools/split-bill/handoff.mjs";
import { calculateBudget } from "../tools/party-budget/budget.mjs";
import { MAX_PEOPLE, MAX_TOTAL } from "../tools/split-bill/split.mjs";

test("予算計算の各条件を、割り勘計算機が読める人数と予算に変換する", () => {
  const plans = calculateBudget({ guests: 10, course: 4000, extras: 2500, absent: 2, cancellationFee: 2000, unit: 100 });
  const received = plans.map(({ payers, total }) => readHandoff(handoffHash({ people: payers, total })));
  assert.deepEqual(received, [
    { people: 10, total: 42500 },
    { people: 8, total: 34500 },
    { people: 8, total: 42500 },
    { people: 8, total: 38500 },
  ]);
});

test("割り勘計算機の入力範囲外は引き継がない", () => {
  assert.equal(handoffHash({ people: 8, total: 0 }), "");
  assert.equal(handoffHash({ people: 1, total: 1000 }), "");
  assert.equal(handoffHash({ people: MAX_PEOPLE + 1, total: 1000 }), "");
  assert.equal(handoffHash({ people: 2, total: MAX_TOTAL + 1 }), "");
  assert.equal(handoffHash({ people: 2.5, total: 1000 }), "");
  assert.deepEqual(readHandoff(handoffHash({ people: MAX_PEOPLE, total: MAX_TOTAL })), { people: MAX_PEOPLE, total: MAX_TOTAL });
});

test("想定外のハッシュや改ざんされた値は無視する", () => {
  for (const hash of ["", "#", "#people=8", "#total=1000", "#people=08&total=1000", "#people=8&total=1e4",
    "#people=8&total=-1", "#people=8&total=1000&name=a", "#people=1&total=1000", `#people=8&total=${MAX_TOTAL + 1}`,
    "#people=8&total=1000.5", "#bill-how"]) {
    assert.equal(readHandoff(hash), null, hash);
  }
  assert.deepEqual(readHandoff("people=3&total=10000"), { people: 3, total: 10000 });
});
