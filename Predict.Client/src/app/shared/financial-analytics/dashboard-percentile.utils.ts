export function percentileRank(
  sortedAmounts: number[],
  amount: number,
): number {
  if (sortedAmounts.length < 2) return 50;
  const bound = (includeEqual: boolean) => {
    let low = 0;
    let high = sortedAmounts.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (
        sortedAmounts[middle] < amount ||
        (includeEqual && sortedAmounts[middle] === amount)
      )
        low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const first = bound(false);
  const afterLast = bound(true);
  return ((first + afterLast - 1) / 2 / (sortedAmounts.length - 1)) * 100;
}

export function trendPercentiles(buckets: { first: number; second: number }[]) {
  const amounts = buckets
    .flatMap(({ first, second }) => [first, second])
    .sort((a, b) => a - b);
  // Include a zero baseline so a positive minimum remains visible in column charts.
  if (!amounts.includes(0)) amounts.unshift(0);
  const rank = (amount: number) =>
    amount <= 0 ? 0 : percentileRank(amounts, amount);
  return buckets.map(({ first, second }) => ({
    first: rank(first),
    second: rank(second),
  }));
}
