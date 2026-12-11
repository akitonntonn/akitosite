export const MAX_GUESTS = 300;
export const MAX_COURSE = 1_000_000;
export const MAX_EXTRAS = 10_000_000;

function inRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function calculateBudget({ guests, course, extras = 0, absent = 0, cancellationFee = 0, unit }) {
  if (!inRange(guests, 2, MAX_GUESTS) || !inRange(course, 0, MAX_COURSE) || !inRange(extras, 0, MAX_EXTRAS)) return null;
  if (!inRange(absent, 0, guests - 1) || ![1, 100, 500].includes(unit)) return null;

  if (!inRange(cancellationFee, 0, MAX_COURSE)) return null;

  function scenario(title, payers, billed, cancellation = 0) {
    const total = billed * course + extras + cancellation;
    const fee = Math.ceil(total / (payers * unit)) * unit;
    return { title, payers, total, fee, remainder: fee * payers - total };
  }

  const plans = [scenario("全員が参加", guests, guests)];
  if (absent) {
    const attending = guests - absent;
    plans.push(
      scenario("欠席分のコース代がかからない", attending, attending),
      scenario("欠席分のコース代も全額かかる", attending, guests),
    );
    if (cancellationFee > 0 && cancellationFee !== course) {
      plans.push(scenario("入力したキャンセル料で試算", attending, attending, absent * cancellationFee));
    }
  }
  return plans;
}
