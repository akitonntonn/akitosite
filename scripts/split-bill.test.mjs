import assert from "node:assert/strict";
import test from "node:test";
import { MAX_PEOPLE, MAX_TOTAL, splitBill } from "../tools/split-bill/split.mjs";

test("均等割りは1円単位で分けて会計に合わせる", () => {
  assert.deepEqual(splitBill({ total: 10_000, people: 3 }), [
    { label: "全員", amounts: [{ count: 2, amount: 3333 }, { count: 1, amount: 3334 }] },
  ]);
  assert.deepEqual(splitBill({ total: 1, people: 4 })[0].amounts, [
    { count: 3, amount: 0 }, { count: 1, amount: 1 },
  ]);
});

test("ドリンク代の分離と両方の端数を反映する", () => {
  assert.deepEqual(splitBill({ total: 12_005, people: 5, drinks: 3002, drinkPeople: 3 }), [
    { label: "共通分のみ", amounts: [{ count: 2, amount: 1800 }] },
    { label: "ドリンク代も負担", amounts: [{ count: 1, amount: 2801 }, { count: 2, amount: 2802 }] },
  ]);
  assert.deepEqual(splitBill({ total: 501, people: 3, drinks: 101, drinkPeople: 2 })[1].amounts, [
    { count: 2, amount: 184 },
  ]);
});

test("金額・人数の範囲外や矛盾を受け付けない", () => {
  const valid = { total: 999, people: 5 };
  for (const invalid of [
    { total: 0 }, { total: MAX_TOTAL + 1 }, { total: 2.5 }, { total: NaN },
    { people: 1 }, { people: MAX_PEOPLE + 1 }, { people: "4" },
    { drinks: 1000, drinkPeople: 2 }, { drinks: 100, drinkPeople: 5 },
    { drinks: 100, drinkPeople: 0 }, { drinkPeople: 2 },
  ]) assert.equal(splitBill({ ...valid, ...invalid }), null);
});

test("均等とドリンク代別の両方で人数と合計が一致し、同じ負担区分の差は最大1円", () => {
  function verify(total, people, drinks, drinkPeople) {
    const groups = splitBill({ total, people, drinks, drinkPeople });
    let sum = 0;
    let count = 0;
    for (const { amounts } of groups) {
      for (const row of amounts) {
        assert.ok(row.count > 0 && row.amount >= 0 && Number.isInteger(row.amount));
        count += row.count;
        sum += row.count * row.amount;
      }
      assert.ok(amounts.at(-1).amount - amounts[0].amount <= 1);
    }
    assert.equal(sum, total);
    assert.equal(count, people);
    if (drinks) assert.equal(groups[1].amounts.reduce((n, row) => n + row.count, 0), drinkPeople);
  }

  for (let people = 2; people <= 10; people++) {
    for (let total = 1; total <= 30; total++) {
      verify(total, people, 0, 0);
      for (let drinks = 1; drinks <= total; drinks++) {
        for (let drinkPeople = 1; drinkPeople < people; drinkPeople++) {
          verify(total, people, drinks, drinkPeople);
        }
      }
    }
  }
  verify(MAX_TOTAL, MAX_PEOPLE, MAX_TOTAL - 1, MAX_PEOPLE - 1);
});
