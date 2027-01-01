import {
  TransactionCategory,
  TransactionDomain,
} from '../../modules/transaction/models/transactions.model';
import { ReceiptDomain } from '../../modules/receipts/models/receipts-domain.model';
import { monthKey, transactionDate } from './dashboard.utils';

export type DashboardRange =
  | 'last-month'
  | 'three-months'
  | 'six-months'
  | 'twelve-months'
  | 'twenty-four-months'
  | 'last-year'
  | `year-${number}`
  | 'custom'
  | 'all';
export type ChartMode = 'cash-flow' | 'receipts';

export interface DateRange {
  start: Date | null;
  end: Date;
}

export function dashboardRange(
  range: DashboardRange,
  now: Date,
  customStart?: Date,
  customEnd?: Date | null,
): DateRange {
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentTime = new Date(now);
  switch (range) {
    case 'last-month':
      return {
        start: new Date(year, month - 1, 1),
        end: new Date(year, month, 1),
      };
    case 'last-year':
      return { start: new Date(year - 1, 0, 1), end: new Date(year, 0, 1) };
    case 'three-months':
      return { start: new Date(year, month - 2, 1), end: currentTime };
    case 'six-months':
      return { start: new Date(year, month - 5, 1), end: currentTime };
    case 'twelve-months':
      return { start: new Date(year, month - 11, 1), end: currentTime };
    case 'twenty-four-months':
      return { start: new Date(year, month - 23, 1), end: currentTime };
    case 'custom': {
      const requestedStart =
        customStart && Number.isFinite(customStart.getTime())
          ? new Date(
              customStart.getFullYear(),
              customStart.getMonth(),
              customStart.getDate(),
            )
          : new Date(year, month - 2, 1);
      const today = new Date(year, month, now.getDate());
      const selectedEnd =
        customEnd && Number.isFinite(customEnd.getTime())
          ? new Date(
              customEnd.getFullYear(),
              customEnd.getMonth(),
              customEnd.getDate(),
            )
          : today;
      const endDay = selectedEnd < today ? selectedEnd : today;
      const start = requestedStart > endDay ? endDay : requestedStart;
      return {
        start,
        end:
          endDay < today
            ? new Date(
                endDay.getFullYear(),
                endDay.getMonth(),
                endDay.getDate() + 1,
              )
            : currentTime,
      };
    }
    case 'all':
      return { start: null, end: currentTime };
    default: {
      const selectedYear = Number(range.slice(5));
      const validYear =
        Number.isInteger(selectedYear) &&
        selectedYear >= 1900 &&
        selectedYear <= year
          ? selectedYear
          : year;
      return {
        start: new Date(validYear, 0, 1),
        end: validYear === year ? currentTime : new Date(validYear + 1, 0, 1),
      };
    }
  }
}

export function firstActivityDay(dates: (Date | null)[], now: Date): Date {
  const earliest = dates.reduce(
    (first, date) =>
      date && Number.isFinite(date.getTime()) && date < first ? date : first,
    now,
  );
  return new Date(
    earliest.getFullYear(),
    earliest.getMonth(),
    earliest.getDate(),
  );
}

export function dashboardYears(dates: (Date | null)[], now: Date): number[] {
  const currentYear = now.getFullYear();
  const earliestYear = dates.reduce((earliest, date) => {
    if (!date || !Number.isFinite(date.getTime()) || date > now)
      return earliest;
    const year = date.getFullYear();
    return year >= 1900 ? Math.min(earliest, year) : earliest;
  }, currentYear);
  return Array.from(
    { length: currentYear - earliestYear + 1 },
    (_, index) => currentYear - index,
  );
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
  const endMidnight = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate(),
  );
  const exclusiveDay =
    end > endMidnight
      ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1)
      : endMidnight;
  const days = Math.round(
    (Date.UTC(
      exclusiveDay.getFullYear(),
      exclusiveDay.getMonth(),
      exclusiveDay.getDate(),
    ) -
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

export function chartInterval(
  range: DateRange,
  dates: (Date | null)[],
): 'Weekly' | 'Monthly' | 'Yearly' {
  const valid = dates.filter((date): date is Date => inRange(date, range));
  const earliest = valid.reduce<Date | null>(
    (a, b) => (!a || b < a ? b : a),
    null,
  );
  const latest = valid.reduce<Date | null>(
    (a, b) => (!a || b > a ? b : a),
    null,
  );
  const start = range.start ?? earliest;
  if (!start) return 'Monthly';
  const end = range.start ? new Date(range.end.getTime() - 1) : latest!;
  if (range.start && monthKey(start) === monthKey(end)) return 'Weekly';
  const months =
    (end.getFullYear() - start.getFullYear()) * 12 +
    end.getMonth() -
    start.getMonth() +
    1;
  return months > 24 ? 'Yearly' : 'Monthly';
}

export function buildChart(
  transactions: TransactionDomain[],
  receipts: ReceiptDomain[],
  range: DateRange,
  mode: ChartMode,
  now: Date,
  ignoreInternalTransfers = true,
  dailyWhenWeekly = false,
  omitEmptyCurrentMonth = false,
  intervalOverride?: 'Weekly' | 'Monthly' | 'Yearly',
): ChartBucket[] {
  const dates = (
    mode === 'cash-flow'
      ? transactions.map(transactionDate)
      : receipts.map((item) => item.date)
  ).filter((date): date is Date => inRange(date, range));
  if (!dates.length) return [];

  const latest = dates.reduce((a, b) => (a > b ? a : b));
  const earliest = dates.reduce((a, b) => (a < b ? a : b));
  const start =
    range.start ?? new Date(earliest.getFullYear(), earliest.getMonth(), 1);
  const interval = intervalOverride ?? chartInterval(range, dates);
  const buckets: {
    label: string;
    start: Date;
    end: Date;
    first: number;
    second: number;
  }[] = [];
  if (interval === 'Weekly' && dailyWhenWeekly) {
    for (
      let date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
      );
      date < range.end;
      date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
    ) {
      buckets.push({
        label: date.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
        }),
        start: date,
        end: new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate() + 1,
        ),
        first: 0,
        second: 0,
      });
    }
  } else if (interval === 'Weekly') {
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
    const endMonth = range.start ? new Date(range.end.getTime() - 1) : latest;
    const lastMonth = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
    if (interval === 'Yearly') {
      for (
        let year = start.getFullYear();
        year <= lastMonth.getFullYear();
        year++
      ) {
        buckets.push({
          label: String(year),
          start: new Date(year, 0, 1),
          end: new Date(year + 1, 0, 1),
          first: 0,
          second: 0,
        });
      }
    } else {
      const firstMonth = new Date(start.getFullYear(), start.getMonth(), 1);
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
  }
  const bucketFor = (date: Date | null) =>
    inRange(date, range)
      ? buckets.find((bucket) => date! >= bucket.start && date! < bucket.end)
      : undefined;
  if (mode === 'cash-flow') {
    for (const item of transactions) {
      if (
        ignoreInternalTransfers &&
        item.category === TransactionCategory.INTERNAL_TRANSFER
      )
        continue;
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
  let visibleBuckets = buckets
    .filter(
      (bucket) =>
        !omitEmptyCurrentMonth ||
        interval !== 'Monthly' ||
        bucket.start.getFullYear() !== now.getFullYear() ||
        bucket.start.getMonth() !== now.getMonth() ||
        bucket.first > 0 ||
        bucket.second > 0,
    );
  return visibleBuckets.map(({ label, first, second }) => ({
      label,
      first,
      second,
      firstHeight: max ? (first / max) * 100 : 0,
      secondHeight: max ? (second / max) * 100 : 0,
    }));
}

export function chartGrouping({ start, end }: DateRange): string {
  if (start && monthKey(start) === monthKey(new Date(end.getTime() - 1))) {
    return 'Grouped into 7-day periods.';
  }
  if (!start) return 'Totals across all available records.';
  if (
    (end.getFullYear() - start.getFullYear()) * 12 +
      end.getMonth() -
      start.getMonth() +
      1 >
    24
  ) {
    return 'Yearly totals.';
  }
  return 'Monthly totals.';
}
