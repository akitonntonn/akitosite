export const MAX_TOTAL = 100_000_000;
export const MAX_PEOPLE = 300;

function isIntegerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function summarize(count, amount) {
  return count ? [{ count, amount }] : [];
}

function splitPool(total, people) {
  return { base: Math.floor(total / people), extra: total % people };
}

export function splitBill({ total, people, drinks = 0, drinkPeople = 0 }) {
  if (!isIntegerInRange(total, 1, MAX_TOTAL) || !isIntegerInRange(people, 2, MAX_PEOPLE)) return null;
  if (!isIntegerInRange(drinks, 0, total)) return null;
  if (drinks && !isIntegerInRange(drinkPeople, 1, people - 1)) return null;
  if (!drinks && drinkPeople !== 0) return null;

  const common = splitPool(total - drinks, people);
  if (!drinks) {
    return [{ label: "全員", amounts: [
      ...summarize(people - common.extra, common.base),
      ...summarize(common.extra, common.base + 1),
    ] }];
  }

  const drink = splitPool(drinks, drinkPeople);
  const commonExtraWithDrinks = Math.min(common.extra, drinkPeople);
  const commonExtraWithoutDrinks = common.extra - commonExtraWithDrinks;
  // Favor people who did not receive the common remainder before adding a second yen.
  const twoExtra = Math.max(0, commonExtraWithDrinks + drink.extra - drinkPeople);
  const oneExtra = commonExtraWithDrinks + drink.extra - 2 * twoExtra;
  const baseWithDrinks = common.base + drink.base;
  return [
    { label: "共通分のみ", amounts: [
      ...summarize(people - drinkPeople - commonExtraWithoutDrinks, common.base),
      ...summarize(commonExtraWithoutDrinks, common.base + 1),
    ] },
    { label: "ドリンク代も負担", amounts: [
      ...summarize(drinkPeople - oneExtra - twoExtra, baseWithDrinks),
      ...summarize(oneExtra, baseWithDrinks + 1),
      ...summarize(twoExtra, baseWithDrinks + 2),
    ] },
  ];
}
