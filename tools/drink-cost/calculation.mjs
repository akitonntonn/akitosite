export function calculateDrinkCost({ price, volume, pour, loss, extra, sale, target }) {
  // 入力は0.1 mL・0.1%単位。境界は整数にそろえて比較する。
  const availableThousandths = volume * (1000 - Math.round(loss * 10));
  const pourThousandths = Math.round(pour * 10) * 100;
  if (pourThousandths > availableThousandths) return null;

  const servingCost = price * (pourThousandths / availableThousandths) + extra;
  // 円の切り上げだけは、入力の最小単位を使い整数で厳密に求める。
  const capacity = BigInt(availableThousandths);
  const scaledCost = BigInt(price) * BigInt(pourThousandths) * 100n +
    BigInt(Math.round(extra * 100)) * capacity;
  const numerator = scaledCost * 10n;
  const denominator = capacity * BigInt(Math.round(target * 10));
  return {
    servingCost,
    costRate: 100 * servingCost / sale,
    targetPrice: Number((numerator + denominator - 1n) / denominator),
  };
}
