import {
  TransactionCategory,
  TransactionDomain,
} from '../../modules/transaction/models/transactions.model';
import { DateRange, chartInterval, inRange } from './dashboard-range.utils';
import { transactionDate } from './dashboard.utils';
import { SCATTER_MARKERS } from './scatter-markers';
import { percentileRank } from './dashboard-percentile.utils';
export { percentileRank } from './dashboard-percentile.utils';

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

export function spendingScatter(
  transactions: TransactionDomain[],
  range: DateRange,
  categoryPalette: { name: string; color: string }[] = [],
  ignoreInternalTransfers = true,
) {
  let expenses = transactions
    .flatMap((item) => {
      const date = transactionDate(item);
      if (
        !inRange(date, range) ||
        !Number.isFinite(item.amount) ||
        (item.amount ?? 0) >= 0 ||
        item.categoryLabel?.trim().toLocaleLowerCase() === 'money received' ||
        (ignoreInternalTransfers &&
          item.category === TransactionCategory.INTERNAL_TRANSFER)
      )
        return [];
      const day = new Date(
        date!.getFullYear(),
        date!.getMonth(),
        date!.getDate(),
      );
      return [
        {
          date: day,
          amount: Math.abs(item.amount ?? 0),
          category: item.categoryLabel?.trim() || 'Other',
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (!expenses.length) return null;
  const categoryTotals = new Map<string, number>();
  for (const expense of expenses)
    categoryTotals.set(
      expense.category,
      (categoryTotals.get(expense.category) ?? 0) + expense.amount,
    );
  const visibleCategories = new Set(
    [...categoryTotals]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([category]) => category),
  );
  expenses = expenses.map((expense) =>
    visibleCategories.has(expense.category)
      ? expense
      : { ...expense, category: 'Other categories' },
  );
  const rawInterval = chartInterval(
    range,
    expenses.map((item) => item.date),
  );
  const interval = rawInterval === 'Weekly' ? 'Daily' : rawInterval;
  const dailyTotals = new Map<
    string,
    {
      date: Date;
      amount: number;
      category: string;
      transactionCount: number;
    }
  >();
  for (const expense of expenses) {
    const date =
      interval === 'Yearly'
        ? new Date(expense.date.getFullYear(), 0, 1)
        : interval === 'Monthly'
          ? new Date(expense.date.getFullYear(), expense.date.getMonth(), 1)
          : expense.date;
    const key = JSON.stringify([date.getTime(), expense.category]);
    const total = dailyTotals.get(key);
    if (total) {
      total.amount += expense.amount;
      total.transactionCount++;
    } else {
      dailyTotals.set(key, { ...expense, date, transactionCount: 1 });
    }
  }
  const totals = [...dailyTotals.values()];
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
  const first = totals[0].date.getTime();
  const last = totals[totals.length - 1].date.getTime();
  const sortedAmounts = totals.map((item) => item.amount).sort((a, b) => a - b);
  const largest = [...totals].sort((a, b) => b.amount - a.amount).slice(0, 10);
  return {
    interval,
    count: expenses.length,
    categories: [...names].sort().map((name) => ({
      name,
      color: categoryColors.get(name)!,
      marker: categoryMarkers.get(name)!,
    })),
    points: totals.map((point) => ({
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
