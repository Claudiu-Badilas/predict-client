import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { DateRange, inRange } from './dashboard-range.utils';
import { transactionDate } from './dashboard.utils';
import { SCATTER_MARKERS } from './scatter-markers';

export const CATEGORY_COLORS = [
  '#238a83',
  '#388ac2',
  '#8d72c5',
  '#d58c40',
  '#6a9c62',
  '#94a3b8',
];

const EXTRA_CATEGORY_COLORS = [
  '#bd6484',
  '#5379b8',
  '#b27739',
  '#478d99',
  '#8364aa',
  '#738340',
  '#ad6152',
  '#477b65',
  '#856f56',
  '#6e7c9a',
];

function scatterCategoryColors(
  names: string[],
  preferred: { name: string; color: string }[],
): Map<string, string> {
  const colors = new Map(preferred.map((item) => [item.name, item.color]));
  const used = new Set(colors.values());
  const palette = [...CATEGORY_COLORS, ...EXTRA_CATEGORY_COLORS];
  let index = 0;
  for (const name of [...new Set(names)].sort()) {
    if (colors.has(name)) continue;
    while (index < palette.length && used.has(palette[index])) index++;
    const color =
      palette[index] ?? `hsl(${Math.round((index * 137.508) % 360)} 55% 45%)`;
    colors.set(name, color);
    used.add(color);
    index++;
  }
  return colors;
}

export function donutSegments(
  categories: { name: string; amount: number }[],
  total: number,
) {
  if (total <= 0) return { segments: [] };
  const entries = categories.map((item) => ({ ...item }));
  const remainder = Math.max(
    0,
    total - entries.reduce((sum, item) => sum + item.amount, 0),
  );
  if (remainder > 0.000001)
    entries.push({ name: 'Other categories', amount: remainder });
  const segments = entries.map((item, index) => {
    const share = (item.amount / total) * 100;
    return {
      ...item,
      share,
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    };
  });
  return { segments };
}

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

export function spendingScatter(
  transactions: TransactionDomain[],
  range: DateRange,
  categoryPalette: { name: string; color: string }[] = [],
) {
  const expenses = transactions
    .flatMap((item) => {
      const date = transactionDate(item);
      if (
        !inRange(date, range) ||
        !Number.isFinite(item.amount) ||
        (item.amount ?? 0) >= 0 ||
        item.category === TransactionCategory.INTERNAL_TRANSFER
      )
        return [];
      return [
        {
          date: date!,
          amount: Math.abs(item.amount ?? 0),
          category: item.categoryLabel?.trim() || 'Other',
          name:
            item.merchantName ||
            item.provider ||
            item.categoryLabel ||
            'Transaction',
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (!expenses.length) return null;
  const categoryColors = scatterCategoryColors(
    expenses.map((item) => item.category),
    categoryPalette,
  );
  const names = new Set(expenses.map((item) => item.category));
  const markerOrder = [
    ...new Set([
      ...categoryPalette
        .map((item) => item.name)
        .filter((name) => names.has(name)),
      ...[...names]
        .filter((name) => !categoryPalette.some((item) => item.name === name))
        .sort(),
    ]),
  ];
  const categoryMarkers = new Map(
    markerOrder.map((name, index) => [
      name,
      SCATTER_MARKERS[index % SCATTER_MARKERS.length],
    ]),
  );
  const first = range.start?.getTime() ?? expenses[0].date.getTime();
  const last = range.start
    ? range.end.getTime() - 1
    : expenses[expenses.length - 1].date.getTime();
  const sortedAmounts = expenses
    .map((item) => item.amount)
    .sort((a, b) => a - b);
  // Keep the largest transactions visible when the plot contains many points.
  const limit = 350;
  const largest = [...expenses]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);
  const sampled =
    expenses.length <= limit
      ? expenses
      : [
          ...new Set([
            ...largest,
            ...Array.from(
              { length: limit - largest.length },
              (_, index) =>
                expenses[
                  Math.floor(
                    (index * (expenses.length - 1)) /
                      (limit - largest.length - 1),
                  )
                ],
            ),
          ]),
        ];
  return {
    count: expenses.length,
    categories: [...new Set(sampled.map((point) => point.category))]
      .sort()
      .map((name) => ({
        name,
        color: categoryColors.get(name)!,
        marker: categoryMarkers.get(name)!,
      })),
    points: sampled.map((point) => ({
      ...point,
      color: categoryColors.get(point.category)!,
      marker: categoryMarkers.get(point.category)!,
      percentile: percentileRank(sortedAmounts, point.amount),
    })),
    ticks: Array.from(
      { length: 5 },
      (_, index) => new Date(first + ((last - first) * index) / 4),
    ),
    largest,
  };
}
