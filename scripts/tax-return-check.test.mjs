import test from "node:test";
import assert from "node:assert/strict";
import { judge } from "../tools/tax-return-check/check.mjs";

test("会社員: 副業20万円超・給与2,000万円超なら必要", () => {
  assert.equal(judge({ work: "employee", side20: true }).status, "required");
  assert.equal(judge({ work: "employee", over20m: true }).status, "required");
  assert.equal(judge({ work: "employee" }).status, "none");
});

test("会社員: 医療費・ふるさと納税6か所以上・住宅ローン1年目は還付申告", () => {
  for (const key of ["medical", "furusato", "housing", "missed"]) {
    const r = judge({ work: "employee", [key]: true });
    assert.equal(r.status, "refund", key);
    assert.equal(r.refunds.length, 1);
  }
});

test("副業20万円以下は住民税の申告が必要", () => {
  const r = judge({ work: "employee", sideSmall: true });
  assert.equal(r.status, "none");
  assert.match(r.notes.join(""), /住民税の申告/);
});

test("確定申告するとワンストップ特例は無効", () => {
  const r = judge({ work: "employee", side20: true, furusato: true });
  assert.match(r.notes.join(""), /ワンストップ特例の申請は無効/);
});

test("個人事業主・年金・退職者", () => {
  assert.equal(judge({ work: "freelance", profit: true }).status, "required");
  assert.equal(judge({ work: "freelance", withheld: true }).status, "refund");
  assert.equal(judge({ work: "freelance" }).status, "none");
  assert.equal(judge({ work: "pension" }).status, "none");
  assert.equal(judge({ work: "pension", pension400: true }).status, "required");
  assert.equal(judge({ work: "retired" }).status, "refund");
  assert.equal(judge({ work: "boss" }), null);
});

test("所得税がかからない個人事業主には市区町村への申告を案内", () => {
  assert.match(judge({ work: "freelance" }).notes.join(""), /市区町村への申告/);
});
