export function evaluateRoll(dice) {
  if (!Array.isArray(dice) || dice.length !== 3) return null;
  const sorted = [...dice];
  if (sorted.some(value => !Number.isInteger(value) || value < 1 || value > 6)) return null;
  const [first, second, third] = sorted.sort((a, b) => a - b);

  if (first === third) {
    return first === 1
      ? { name: "ピンゾロ", detail: "1が3つそろった、いちばん強い役です。" }
      : { name: "ゾロ目", detail: "2〜6のどれかが3つそろいました。ゾロ目同士は同じ強さです。" };
  }
  if (first === second || second === third) {
    const eye = first === second ? third : first;
    return { name: `${eye}の目`, detail: `同じ2個を外すと、残る目は${eye}です。` };
  }
  if (first === 4 && second === 5 && third === 6) {
    return { name: "シゴロ", detail: "4・5・6がそろいました。通常の目より強い役です。" };
  }
  if (first === 1 && second === 2 && third === 3) {
    return { name: "ヒフミ", detail: "1・2・3がそろった、いちばん弱い役です。" };
  }
  return { name: "目なし", detail: "役の組み合わせに当てはまりません。対面で振り直す場合は、始める前に上限を決めましょう。" };
}
