import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { DateRange, inRange } from './dashboard-range.utils';
import { transactionDate } from './dashboard.utils';

export const CATEGORY_COLORS = [
  '#238a83',
  '#388ac2',
  '#8d72c5',
  '#d58c40',
  '#6a9c62',
  '#94a3b8',
];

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
) {
  const expenses = transactions
    .flatMap((item) => {
      const date = transactionDate(item);
      if (
        !inRange(date, range) ||
        (item.amount ?? 0) >= 0 ||
        item.category === TransactionCategory.INTERNAL_TRANSFER
      )
        return [];
      return [
        {
          date: date!,
          amount: Math.abs(item.amount ?? 0),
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
  const first = range.start?.getTime() ?? expenses[0].date.getTime();
  const last = range.start
    ? range.end.getTime() - 1
    : expenses[expenses.length - 1].date.getTime();
  const maxAmount = expenses.reduce(
    (max, item) => Math.max(max, item.amount),
    0,
  );
  const scale = 10 ** Math.floor(Math.log10(maxAmount));
  const max = Math.ceil(maxAmount / scale) * scale;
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
    max,
    points: sampled,
    ticks: Array.from(
      { length: 5 },
      (_, index) => new Date(first + ((last - first) * index) / 4),
    ),
    largest,
  };
}
