// 2026年分（令和8年分）の確定申告が必要か、すると税金が戻る可能性があるかの判定。
export const PERIOD = { start: "2027年2月16日（火）", end: "2027年3月15日（月）", refundFrom: "2027年1月1日" };

const REFUNDS = {
  medical: "医療費が10万円（所得200万円未満は所得の5%）を超えた → 医療費控除",
  furusato: "ふるさと納税の寄付先が6自治体以上、またはワンストップ特例の申請をしていない → 寄付金控除",
  housing: "住宅ローンを組んで家に住み始めた最初の年 → 住宅ローン控除（2年目からは年末調整）",
  retired: "年の途中で退職して、年末調整を受けていない → 払いすぎた所得税の精算",
  missed: "iDeCo・生命保険料などの控除を年末調整で出し忘れた",
  withheld: "報酬から所得税を差し引かれている（源泉徴収） → 経費や控除を引くと戻る場合",
};

export function judge(a) {
  const work = a.work;
  if (!["employee", "freelance", "pension", "retired"].includes(work)) return null;
  const required = [];
  if (work === "employee") {
    if (a.over20m) required.push("給与の収入が2,000万円を超える");
    if (a.side20) required.push("副業などの所得（給与以外）や、2か所目の給与が年20万円を超える");
  }
  if (work === "freelance" && a.profit) required.push("事業などの所得が、基礎控除や社会保険料などの控除の合計を超える（所得税がかかる）");
  if (work === "pension") {
    if (a.pension400) required.push("公的年金などの収入が400万円を超える");
    if (a.side20) required.push("年金以外の所得が年20万円を超える");
  }
  if (work === "retired" && a.side20) required.push("給与以外の所得が年20万円を超える");

  const refundKeys = ["medical", "furusato", "housing", "missed"];
  if (work === "retired") refundKeys.push("retired");
  if (work === "freelance") refundKeys.push("withheld");
  const refunds = refundKeys.filter(key => a[key] || (key === "retired" && work === "retired")).map(key => REFUNDS[key]);

  const status = required.length ? "required" : refunds.length ? "refund" : "none";
  const notes = [];
  if (status === "required" && a.furusato) notes.push("確定申告をする場合、ワンストップ特例の申請は無効になります。ふるさと納税の寄付はすべて確定申告書に記入してください。");
  if (a.sideSmall && !a.side20) notes.push("副業などの所得が20万円以下で確定申告をしない場合も、住民税の申告は必要です。お住まいの市区町村に申告してください。");
  if (work === "freelance" && !a.profit) notes.push("所得税がかからなくても、国民健康保険料や住民税の計算のため、市区町村への申告が必要な場合があります。");
  if (status === "refund") notes.push(`還付のための申告は ${PERIOD.refundFrom} から5年間できます。混み合う2〜3月を避けて早めに出せます。`);
  if (status === "required") notes.push(`申告と納税の期限は ${PERIOD.end} です。期間は ${PERIOD.start} から始まります（還付を受けるだけなら1月から提出できます）。`);
  return { status, required, refunds, notes };
}
