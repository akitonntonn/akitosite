import { MAX_PEOPLE, MAX_TOTAL } from "./split.mjs";

// 予算計算機から割り勘計算機へ、人数と予算だけを渡す。
// URLのハッシュを使い、サーバーのログや計測のページURLに金額を残さない。
function inRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function handoffHash({ people, total }) {
  if (!inRange(people, 2, MAX_PEOPLE) || !inRange(total, 1, MAX_TOTAL)) return "";
  return `#people=${people}&total=${total}`;
}

export function readHandoff(hash) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ""));
  if ([...params.keys()].some(key => key !== "people" && key !== "total")) return null;
  const raw = [params.get("people"), params.get("total")];
  if (raw.some(value => !/^[1-9]\d{0,8}$/.test(value ?? ""))) return null;
  const [people, total] = raw.map(Number);
  return inRange(people, 2, MAX_PEOPLE) && inRange(total, 1, MAX_TOTAL) ? { people, total } : null;
}
