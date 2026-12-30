import { describe, expect, it } from 'vitest';
import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import {
  buildChart,
  dashboardRange,
  inRange,
  previousRange,
} from './dashboard-range.utils';

const now = new Date(2026, 0, 15, 13);
const transaction = (
  amount: number,
  date: Date,
  category = TransactionCategory.OTHER,
) =>
  ({
    amount,
    completionDate: date,
    registrationDate: null,
    category,
  }) as TransactionDomain;

describe('dashboard date ranges', () => {
  it('uses calendar boundaries across years', () => {
    expect(dashboardRange('last-month', now)).toEqual({
      start: new Date(2025, 11, 1),
      end: new Date(2026, 0, 1),
    });
    expect(dashboardRange('last-year', now)).toEqual({
      start: new Date(2025, 0, 1),
      end: new Date(2026, 0, 1),
    });
    expect(dashboardRange('three-months', now).start).toEqual(
      new Date(2025, 10, 1),
    );
    expect(dashboardRange('six-months', now).start).toEqual(
      new Date(2025, 7, 1),
    );
    expect(dashboardRange('twelve-months', now)).toEqual({
      start: new Date(2025, 1, 1),
      end: new Date(2026, 0, 16),
    });
    expect(dashboardRange('three-months', now).end).toEqual(
      new Date(2026, 0, 16),
    );
  });

  it('excludes the end boundary and compares equal numbers of calendar days', () => {
    const range = dashboardRange('last-month', now);
    expect(inRange(new Date(2025, 11, 31, 23), range)).toBe(true);
    expect(inRange(new Date(2026, 0, 1), range)).toBe(false);
    expect(inRange(null, range)).toBe(false);
    expect(previousRange(range)).toEqual({
      start: new Date(2025, 9, 31),
      end: new Date(2025, 11, 1),
    });
    expect(previousRange(dashboardRange('all', now))).toBeNull();
  });
});

describe('dashboard charts', () => {
  it('groups last month into seven-day periods and excludes transfers', () => {
    const range = dashboardRange('last-month', now);
    const chart = buildChart(
      [
        transaction(100, new Date(2025, 11, 2)),
        transaction(-40, new Date(2025, 11, 9)),
        transaction(
          -20,
          new Date(2025, 11, 9),
          TransactionCategory.INTERNAL_TRANSFER,
        ),
        transaction(-99, new Date(2026, 0, 1)),
      ],
      [],
      range,
      'cash-flow',
      now,
    );
    expect(chart).toHaveLength(5);
    expect(chart[0]).toMatchObject({
      label: '1–7',
      first: 100,
      second: 0,
      firstHeight: 100,
    });
    expect(chart[1]).toMatchObject({ first: 0, second: 40, secondHeight: 40 });
  });

  it('groups receipts by month and leaves missing months empty', () => {
    const receipts = [
      { date: new Date(2025, 10, 5), totalPrice: 50, totalDiscount: 5 },
      { date: new Date(2026, 0, 5), totalPrice: 100, totalDiscount: 10 },
    ] as ReceiptDomain[];
    const chart = buildChart(
      [],
      receipts,
      dashboardRange('three-months', now),
      'receipts',
      now,
    );
    expect(chart).toHaveLength(3);
    expect(chart.map((bucket) => bucket.first)).toEqual([50, 0, 100]);
    expect(chart[2].secondHeight).toBe(10);
  });
});
