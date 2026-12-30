import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import { monthKey, transactionDate } from './dashboard.utils';

export type DashboardRange =
  | 'last-month'
  | 'three-months'
  | 'six-months'
  | 'twelve-months'
  | 'last-year'
  | 'all';
export type ChartMode = 'cash-flow' | 'receipts';

export interface DateRange {
  start: Date | null;
  end: Date;
}

export function dashboardRange(range: DashboardRange, now: Date): DateRange {
  const year = now.getFullYear();
  const month = now.getMonth();
  const tomorrow = new Date(year, month, now.getDate() + 1);
  switch (range) {
    case 'last-month':
      return {
        start: new Date(year, month - 1, 1),
        end: new Date(year, month, 1),
      };
    case 'last-year':
      return { start: new Date(year - 1, 0, 1), end: new Date(year, 0, 1) };
    case 'three-months':
      return { start: new Date(year, month - 2, 1), end: tomorrow };
    case 'six-months':
      return { start: new Date(year, month - 5, 1), end: tomorrow };
    case 'twelve-months':
      return { start: new Date(year, month - 11, 1), end: tomorrow };
    case 'all':
      return { start: null, end: tomorrow };
  }
}

export function inRange(date: Date | null, range: DateRange): boolean {
  return (
    !!date &&
    Number.isFinite(date.getTime()) &&
    (!range.start || date >= range.start) &&
    date < range.end
  );
}

export function previousRange(range: DateRange): DateRange | null {
  if (!range.start) return null;
  const start = range.start;
  const end = range.end;
  const days = Math.round(
    (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
      Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) /
      86400000,
  );
  return {
    start: new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() - days,
    ),
    end: start,
  };
}

export interface ChartBucket {
  label: string;
  first: number;
  second: number;
  firstHeight: number;
  secondHeight: number;
}

export function buildChart(
  transactions: TransactionDomain[],
  receipts: ReceiptDomain[],
  range: DateRange,
  mode: ChartMode,
  now: Date,
): ChartBucket[] {
  const dates = (
    mode === 'cash-flow'
      ? transactions.map(transactionDate)
      : receipts.map((item) => item.date)
  ).filter((date): date is Date => inRange(date, range));
  if (!dates.length) return [];

  const latest = dates.reduce((a, b) => (a > b ? a : b));
  const start =
    range.start ?? new Date(latest.getFullYear(), latest.getMonth() - 11, 1);
  const singleMonth =
    range.start !== null &&
    monthKey(start) === monthKey(new Date(range.end.getTime() - 1));
  const buckets: {
    label: string;
    start: Date;
    end: Date;
    first: number;
    second: number;
  }[] = [];
  if (singleMonth) {
    const days = new Date(
      start.getFullYear(),
      start.getMonth() + 1,
      0,
    ).getDate();
    for (let day = 1; day <= days; day += 7) {
      buckets.push({
        label: `${day}–${Math.min(day + 6, days)}`,
        start: new Date(start.getFullYear(), start.getMonth(), day),
        end: new Date(
          start.getFullYear(),
          start.getMonth(),
          Math.min(day + 7, days + 1),
        ),
        first: 0,
        second: 0,
      });
    }
  } else {
    const endMonth = range.start
      ? new Date(
          range.end.getFullYear(),
          range.end.getMonth(),
          range.end.getDate() === 1 ? 0 : range.end.getDate() - 1,
        )
      : latest;
    const lastMonth = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
    const firstMonth = new Date(
      Math.max(
        start.getTime(),
        new Date(
          lastMonth.getFullYear(),
          lastMonth.getMonth() - 11,
          1,
        ).getTime(),
      ),
    );
    for (
      let date = firstMonth;
      date <= lastMonth;
      date = new Date(date.getFullYear(), date.getMonth() + 1, 1)
    ) {
      buckets.push({
        label: date.toLocaleDateString('en-GB', {
          month: 'short',
          year: '2-digit',
        }),
        start: date,
        end: new Date(date.getFullYear(), date.getMonth() + 1, 1),
        first: 0,
        second: 0,
      });
    }
  }
  const bucketFor = (date: Date | null) =>
    inRange(date, range)
      ? buckets.find((bucket) => date! >= bucket.start && date! < bucket.end)
      : undefined;
  if (mode === 'cash-flow') {
    for (const item of transactions) {
      if (item.category === TransactionCategory.INTERNAL_TRANSFER) continue;
      const bucket = bucketFor(transactionDate(item));
      if (bucket) {
        bucket.first += Math.max(item.amount ?? 0, 0);
        bucket.second += Math.max(-(item.amount ?? 0), 0);
      }
    }
  } else {
    for (const item of receipts) {
      const bucket = bucketFor(item.date);
      if (bucket) {
        bucket.first += Math.max(item.totalPrice ?? 0, 0);
        bucket.second += Math.max(item.totalDiscount ?? 0, 0);
      }
    }
  }
  const max = Math.max(
    0,
    ...buckets.flatMap((bucket) => [bucket.first, bucket.second]),
  );
  return buckets.map(({ label, first, second }) => ({
    label,
    first,
    second,
    firstHeight: max ? (first / max) * 100 : 0,
    secondHeight: max ? (second / max) * 100 : 0,
  }));
}
