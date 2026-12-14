import test from "node:test";
import assert from "node:assert/strict";
import { salaryIncome, basicDeduction, taxes, furusatoLimit, simulate } from "../tools/tax-saving/tax.mjs";

test("給与所得（令和8・9年分）", () => {
  assert.equal(salaryIncome(1_780_000), 1_040_000); // 最低保障74万円
  assert.equal(salaryIncome(2_195_000), 1_453_000); // 特例の表
  assert.equal(salaryIncome(2_200_000), 1_460_000); // 220万円×70%−8万円
  assert.equal(salaryIncome(5_000_000), 3_560_000); // 500万円×80%−44万円
  assert.equal(salaryIncome(5_001_999), 3_560_000); // 4,000円単位
  assert.equal(salaryIncome(7_000_000), 5_200_000); // ×90%−110万円
  assert.equal(salaryIncome(10_000_000), 8_050_000); // 上限195万円
});

test("所得税の基礎控除（令和8・9年分）", () => {
  assert.equal(basicDeduction(1_320_000), 1_040_000);
  assert.equal(basicDeduction(4_890_000), 1_040_000);
  assert.equal(basicDeduction(4_890_001), 670_000);
  assert.equal(basicDeduction(6_550_001), 620_000);
  assert.equal(basicDeduction(25_000_001), 0);
});

test("年収500万円・社会保険料75万円の会社員", () => {
  const t = taxes(3_560_000, 750_000);
  assert.equal(t.taxable, 1_770_000);
  assert.equal(t.income, 90_300); // 88,500円×1.021
  assert.equal(t.resident, 235_500); // 238,000円−調整控除2,500円
  assert.equal(furusatoLimit(t), 57_000); // 235,500×20%÷(90%−5%×1.021)+2,000
});

test("iDeCoの節税額は所得税と住民税の差", () => {
  const r = simulate({ work: "employee", amount: 5_000_000, social: 750_000, ideco: 23_000 });
  const ideco = r.measures.find(m => m.id === "ideco");
  assert.equal(ideco.income, 14_100);
  assert.equal(ideco.resident, 27_600);
  assert.equal(ideco.saving, 41_700);
  const big = simulate({ work: "employee", amount: 5_000_000, social: 750_000, ideco: 62_000 });
  assert.equal(big.measures[0].saving, 112_400);
});

test("個人事業主: 青色65万円・小規模企業共済・医療費", () => {
  const r = simulate({ work: "freelance", amount: 5_000_000, social: 800_000, ideco: 0, kyosai: 30_000, medical: 150_000, blue: "white" });
  const ids = r.measures.map(m => m.id);
  assert.deepEqual(ids, ["kyosai", "medical", "blue65"]);
  // 白色: 所得500万円 → 基礎控除67万円、課税所得353万円
  assert.equal(r.now.taxable, 3_530_000);
  // 青色65万円で所得435万円 → 基礎控除104万円に戻り、課税所得251万円
  const blue = r.measures.find(m => m.id === "blue65");
  assert.ok(blue.saving > 0);
  assert.equal(r.measures.find(m => m.id === "medical").note, 50_000);
  assert.ok(r.all.saving >= Math.max(...r.measures.map(m => m.saving)));
});

test("会社員は小規模企業共済を選べない・不正な入力はnull", () => {
  for (const input of [
    { work: "employee", amount: 5_000_000, social: 0, kyosai: 10_000 },
    { work: "other", amount: 5_000_000, social: 0 },
    { work: "employee", amount: 0, social: 0 },
    { work: "employee", amount: 5_000_000, social: -1 },
    { work: "employee", amount: 5_000_000, social: 0, ideco: 80_000 },
    { work: "freelance", amount: 5_000_000, social: 0, blue: "gold" },
  ]) assert.equal(simulate(input), null);
});

test("所得が低いと税金0・節税額0", () => {
  const r = simulate({ work: "employee", amount: 1_000_000, social: 150_000, ideco: 5_000 });
  assert.equal(r.now.total, 0);
  assert.equal(r.measures[0].saving, 0);
  assert.equal(r.furusato, 0);
});
