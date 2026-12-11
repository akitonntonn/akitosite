// 料金は /web/ の公開料金プラン（税込）と同じ値。変更時は両方をそろえる。
export const PLANS = [
  { id: "light", name: "ライト", initial: 33000, monthly: 5500, pages: 5, revisions: 1, booking: false },
  { id: "standard", name: "スタンダード", initial: 55000, monthly: 11000, pages: 10, revisions: 3, booking: false },
  { id: "premium", name: "プレミアム", initial: 110000, monthly: 22000, pages: 20, revisions: Infinity, booking: true },
];
export const EXTRA_PAGE = 11000;
export const EXTRA_REVISION = 3300;
export const MIN_YEARS = 1;
export const MAX_YEARS = 10;
export const MAX_PAGES = 100;
export const MAX_REVISIONS = 30;

const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function estimate({ pages, revisions, years, booking }) {
  if (!inRange(pages, 1, MAX_PAGES) || !inRange(revisions, 0, MAX_REVISIONS) ||
      !inRange(years, MIN_YEARS, MAX_YEARS) || typeof booking !== "boolean") return null;
  const months = years * 12;
  const plans = PLANS.map(plan => {
    const extraPages = Math.max(0, pages - plan.pages);
    const overRevisions = Math.max(0, revisions - plan.revisions);
    const pageCost = extraPages * EXTRA_PAGE;
    const revisionCost = overRevisions * EXTRA_REVISION * months;
    const monthlyCost = plan.monthly * months;
    return {
      ...plan,
      available: !booking || plan.booking,
      extraPages,
      overRevisions,
      pageCost,
      revisionCost,
      monthlyCost,
      total: plan.initial + pageCost + monthlyCost + revisionCost,
    };
  });
  const recommended = plans.filter(plan => plan.available)
    .reduce((best, plan) => (!best || plan.total < best.total ? plan : best), null);
  return { months, plans, recommended: recommended.id };
}
