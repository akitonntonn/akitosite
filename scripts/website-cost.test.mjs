import test from "node:test";
import assert from "node:assert/strict";
import { estimate } from "../tools/website-cost/cost.mjs";

const byId = (result, id) => result.plans.find(plan => plan.id === id);

test("1年・条件内なら公開中の初年度総額と一致する", () => {
  const result = estimate({ pages: 5, revisions: 1, years: 1, booking: false });
  assert.equal(byId(result, "light").total, 99000);
  assert.equal(byId(result, "standard").total, 187000);
  assert.equal(byId(result, "premium").total, 374000);
  assert.equal(result.recommended, "light");
});

test("ページ追加と修正超過を加算し、最安のプランを選ぶ", () => {
  // 8ページ・月3回・2年: ライト 33,000+3×11,000+5,500×24+2×3,300×24=356,400
  // スタンダード 55,000+11,000×24=319,000
  const result = estimate({ pages: 8, revisions: 3, years: 2, booking: false });
  assert.equal(byId(result, "light").total, 356400);
  assert.equal(byId(result, "standard").total, 319000);
  assert.equal(result.recommended, "standard");
});

test("予約・採用フォームが必要ならプレミアムだけが対象", () => {
  const result = estimate({ pages: 3, revisions: 0, years: 1, booking: true });
  assert.equal(byId(result, "light").available, false);
  assert.equal(result.recommended, "premium");
});

test("範囲外や不正な入力はnull", () => {
  for (const input of [
    { pages: 0, revisions: 0, years: 1, booking: false },
    { pages: 5, revisions: -1, years: 1, booking: false },
    { pages: 5, revisions: 1, years: 0, booking: false },
    { pages: 5.5, revisions: 1, years: 1, booking: false },
    { pages: 5, revisions: 1, years: 1, booking: "yes" },
  ]) assert.equal(estimate(input), null);
});
