import test from "node:test";
import assert from "node:assert/strict";
import { takeHome } from "../tools/take-home/takehome.mjs";

test("年収500万円・40歳未満", () => {
  const r = takeHome({ pay: 5_000_000 });
  // 月416,667円：健康保険 9.9%÷2=20,625円、支援金 0.23%÷2=479円、厚生年金 9.15%=38,125円
  assert.equal(r.social.health, 20_625 * 12);
  assert.equal(r.social.childSupport, 479 * 12);
  assert.equal(r.social.pension, 38_125 * 12);
  assert.equal(r.social.employment, 25_000);
  assert.equal(r.socialTotal, 735_748);
  assert.equal(r.net, r.pay - r.socialTotal - r.incomeTax - r.resident);
  assert.ok(r.ratio > 75 && r.ratio < 80);
});

test("40歳以上は介護保険が加わる", () => {
  assert.ok(takeHome({ pay: 5_000_000, age40: true }).social.health > takeHome({ pay: 5_000_000 }).social.health);
});

test("厚生年金は月65万円、健康保険は月139万円で頭打ち", () => {
  const r = takeHome({ pay: 24_000_000 });
  assert.equal(r.social.pension, 59_475 * 12);
  assert.equal(r.social.health, Math.round(1_390_000 * 9.9 / 200 - 0.01) * 12);
});

test("低い年収は税金なし・不正な入力はnull", () => {
  const r = takeHome({ pay: 1_000_000 });
  assert.equal(r.incomeTax, 0);
  assert.equal(r.resident, 0);
  assert.equal(takeHome({ pay: -1 }), null);
  assert.equal(takeHome({ pay: 5_000_000, healthRate: 30 }), null);
});

test("ページの早見表が計算結果と一致する", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../tools/take-home/index.html", import.meta.url), "utf8");
  for (const man of [150, 300, 500, 1000]) {
    const r = takeHome({ pay: man * 10_000 });
    const f = v => `${v.toLocaleString("ja-JP")}円`;
    assert.ok(html.includes(`<th scope="row">${man}万円</th><td>${f(r.net)}</td><td>${f(r.monthly)}</td><td>${f(r.socialTotal)}</td><td>${f(r.incomeTax + r.resident)}</td>`), `${man}万円の行`);
  }
});
