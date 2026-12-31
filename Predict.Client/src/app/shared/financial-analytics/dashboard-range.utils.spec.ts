import { describe, expect, it } from 'vitest';
import {
  TransactionCategory,
  TransactionDomain,
} from '../../modules/transaction/models/transactions.model';
import { ReceiptDomain } from '../../modules/receipts/models/receipts-domain.model';
import {
  buildChart,
  chartInterval,
  dashboardRange,
  dashboardYears,
  firstActivityDay,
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
  it('limits the earliest selectable day to the first valid activity', () => {
    expect(
      firstActivityDay(
        [
          new Date(2024, 7, 12, 16),
          new Date(2023, 3, 8, 10),
          new Date(2025, 0, 1),
          new Date(NaN),
          null,
        ],
        now,
      ),
    ).toEqual(new Date(2023, 3, 8));
    expect(firstActivityDay([], now)).toEqual(new Date(2026, 0, 15));
    expect(firstActivityDay([new Date(2027, 0, 1)], now)).toEqual(
      new Date(2026, 0, 15),
    );
  });

  it('offers calendar years back to the earliest activity', () => {
    expect(
      dashboardYears(
        [
          new Date(2023, 5, 1),
          new Date(2025, 1, 1),
          new Date(2027, 0, 1),
          new Date(NaN),
          null,
        ],
        now,
      ),
    ).toEqual([2026, 2025, 2024, 2023]);
    expect(dashboardYears([], now)).toEqual([2026]);
  });

  it('uses full historical years and ends the current year at now', () => {
    expect(dashboardRange('year-2024', now)).toEqual({
      start: new Date(2024, 0, 1),
      end: new Date(2025, 0, 1),
    });
    expect(dashboardRange('year-2026', now)).toEqual({
      start: new Date(2026, 0, 1),
      end: now,
    });
    expect(
      inRange(new Date(2025, 0, 1), dashboardRange('year-2024', now)),
    ).toBe(false);
  });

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
      end: now,
    });
    expect(dashboardRange('twenty-four-months', now)).toEqual({
      start: new Date(2024, 1, 1),
      end: now,
    });
    expect(dashboardRange('three-months', now).end).toEqual(now);
    expect(dashboardRange('six-months', now).end).toEqual(now);
    expect(dashboardRange('all', now).end).toEqual(now);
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

  it('uses the selected start date and the current time for custom ranges', () => {
    const range = dashboardRange('custom', now, new Date(2025, 10, 12, 16));
    expect(range).toEqual({ start: new Date(2025, 10, 12), end: now });
    expect(inRange(new Date(2025, 10, 11), range)).toBe(false);
    expect(inRange(new Date(2026, 0, 15), range)).toBe(true);
    expect(inRange(now, range)).toBe(false);
    expect(dashboardRange('custom', now, new Date(2027, 0, 1)).start).toEqual(
      new Date(2026, 0, 15),
    );
  });

  it('includes the entire selected end day and caps future end dates at now', () => {
    const range = dashboardRange(
      'custom',
      now,
      new Date(2025, 10, 12),
      new Date(2025, 11, 20),
    );
    expect(range).toEqual({
      start: new Date(2025, 10, 12),
      end: new Date(2025, 11, 21),
    });
    expect(inRange(new Date(2025, 11, 20, 23, 59), range)).toBe(true);
    expect(inRange(new Date(2025, 11, 21), range)).toBe(false);
    expect(
      dashboardRange(
        'custom',
        now,
        new Date(2025, 10, 12),
        new Date(2027, 0, 1),
      ).end,
    ).toEqual(now);
    expect(
      dashboardRange(
        'custom',
        now,
        new Date(2025, 11, 25),
        new Date(2025, 11, 20),
      ).start,
    ).toEqual(new Date(2025, 11, 20));
  });
});

describe('dashboard charts', () => {
  it('labels chart intervals using the selected range and available dates', () => {
    expect(chartInterval(dashboardRange('last-month', now), [])).toBe('Weekly');
    expect(chartInterval(dashboardRange('three-months', now), [])).toBe(
      'Monthly',
    );
    const all = dashboardRange('all', now);
    expect(
      chartInterval(all, [new Date(2025, 0, 1), new Date(2025, 11, 1)]),
    ).toBe('Monthly');
    expect(
      chartInterval(all, [new Date(2022, 5, 1), new Date(2025, 11, 1)]),
    ).toBe('Yearly');
    expect(chartInterval(all, [null])).toBe('Monthly');
  });

  it('includes older activity in the all-data chart', () => {
    const chart = buildChart(
      [
        transaction(20, new Date(2022, 5, 1)),
        transaction(30, new Date(2025, 11, 1)),
      ],
      [],
      dashboardRange('all', now),
      'cash-flow',
      now,
    );
    expect(chart.map(({ label, first }) => [label, first])).toEqual([
      ['2022', 20],
      ['2023', 0],
      ['2024', 0],
      ['2025', 30],
    ]);
  });

  it('includes the partial first month and groups long custom ranges by year', () => {
    const short = dashboardRange('custom', now, new Date(2025, 10, 12));
    const chart = buildChart(
      [transaction(10, new Date(2025, 10, 13))],
      [],
      short,
      'cash-flow',
      now,
    );
    expect(chart.map((bucket) => bucket.first)).toEqual([10, 0, 0]);
    const medium = dashboardRange('custom', now, new Date(2024, 6, 12));
    const monthly = buildChart(
      [transaction(30, new Date(2024, 6, 13))],
      [],
      medium,
      'cash-flow',
      now,
    );
    expect(monthly).toHaveLength(19);
    expect(monthly[0].first).toBe(30);
    const long = dashboardRange('custom', now, new Date(2022, 5, 12));
    const yearly = buildChart(
      [transaction(20, new Date(2023, 5, 1))],
      [],
      long,
      'cash-flow',
      now,
    );
    expect(yearly.map((bucket) => bucket.label)).toEqual([
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ]);
    expect(yearly[1].first).toBe(20);
  });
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
