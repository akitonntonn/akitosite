// 令和8・9年分（2026・2027年）の給与収入だけの場合の「年収の壁」。
import { salaryIncome } from "../tax-saving/tax.mjs";

const MAN = 10_000;

// 特定親族特別控除（19〜22歳の子など）。合計所得の上限と控除額（所得税）
const SPECIFIC = [[62, 63], [85, 63], [90, 61], [95, 51], [100, 41], [105, 31], [110, 21], [115, 11], [120, 6], [123, 3]];
// 配偶者控除・配偶者特別控除（納税者の合計所得900万円以下の場合、所得税）
const SPOUSE = [[62, 38], [95, 38], [100, 36], [105, 31], [110, 26], [115, 21], [120, 16], [125, 11], [130, 6], [133, 3]];

const lookup = (table, income) => (table.find(([limit]) => income <= limit * MAN)?.[1] ?? 0) * MAN;

export function parentDeduction({ income, role, age1922 }) {
  if (role === "child") return age1922 ? lookup(SPECIFIC, income) : (income <= 62 * MAN ? 38 * MAN : 0);
  if (role === "spouse") return lookup(SPOUSE, income);
  return 0;
}

export function checkWalls({ pay, role, age1922 = false, student = false, weekly20 = false, large = false }) {
  if (!Number.isInteger(pay) || pay < 0 || pay > 100_000_000 || !["self", "child", "spouse"].includes(role)) return null;
  const income = salaryIncome(pay);
  const walls = [];
  const wall = (id, label, limit, over, detail) => walls.push({ id, label, limit, over, rest: over ? 0 : limit - pay, detail });

  wall("resident", "住民税がかかる", 1_190_000, pay > 1_190_000,
    "給与が119万円を超えると住民税がかかり始めます（独身で扶養なし、東京23区・大阪市などの場合。市区町村によって少し低い場合があります）。");
  wall("income-tax", "所得税がかかる", 1_780_000, pay > 1_780_000,
    "給与所得控除74万円＋基礎控除104万円＝178万円までは所得税がかかりません。社会保険料を払っていると、その分さらに上がります。");

  if (role !== "self") {
    // 控除が満額のまま残る上限と、控除がなくなる上限（給与収入）
    const [keep, zero] = role === "spouse" ? [1_690_000, 2_070_000] : age1922 ? [1_590_000, 1_970_000] : [1_360_000, 1_360_000];
    const who = role === "child" ? "親" : "配偶者";
    wall("tax-dependent", `${who}の税金の控除が減る`, keep, pay > keep,
      role === "child" && !age1922
        ? "給与が136万円を超えると、親の扶養控除（38万円）がなくなります。"
        : `給与が${keep / MAN}万円を超えると${who}の控除が少しずつ減り、${zero / MAN}万円を超えるとなくなります。`);
    const hokenLimit = role === "child" && age1922 ? 1_500_000 : 1_300_000;
    wall("shaho-dependent", `${who}の社会保険の扶養から外れる`, hokenLimit, pay >= hokenLimit,
      `働く契約から見込まれる年収が${hokenLimit / MAN}万円以上になると、${who}の健康保険の扶養から外れ、自分で国民健康保険・国民年金に入るか、勤め先の社会保険に入ります。` +
      (role === "child" && age1922 ? "19〜22歳は150万円未満が基準です（配偶者を除く）。" : ""));
  }

  const joinNow = weekly20 && large && !student;
  return {
    pay,
    income,
    walls,
    deduction: parentDeduction({ income, role, age1922 }),
    shaho: {
      joinNow,
      text: student
        ? "学生（昼間部）は、勤め先の社会保険の対象外です。"
        : joinNow
          ? "週20時間以上で従業員51人以上の勤め先なので、年収にかかわらず勤め先の社会保険（健康保険・厚生年金）に入ります。2026年10月に月8.8万円（年106万円）の条件はなくなりました。"
          : weekly20
            ? "週20時間以上でも、従業員50人以下の勤め先では原則加入しません。2027年10月から36人以上の会社にも広がる予定です。"
            : "週20時間未満なら、勤め先の社会保険には原則入りません。",
    },
  };
}
