import { describe, expect, it } from 'vitest';
import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { donutSegments, spendingScatter } from './dashboard-visuals.utils';

const expense = (
  amount: number,
  day: number,
  category = TransactionCategory.OTHER,
) =>
  ({
    amount,
    completionDate: new Date(2026, 0, day),
    registrationDate: null,
    category,
  }) as TransactionDomain;
const range = { start: new Date(2026, 0, 1), end: new Date(2026, 1, 1) };

describe('dashboard visualizations', () => {
  it('includes the remaining spending in the donut', () => {
    const result = donutSegments([{ name: 'Food', amount: 60 }], 100);
    expect(result.segments.map((item) => item.share)).toEqual([60, 40]);
    expect(result.segments[1].name).toBe('Other categories');
    expect(result.segments[0].color).toMatch(/^#/);
    expect(donutSegments([], 0).segments).toEqual([]);
  });

  it('plots only outgoing non-transfer transactions inside the range', () => {
    const plot = spendingScatter(
      [
        expense(-20, 2),
        expense(-100, 15),
        expense(50, 5),
        expense(-300, 6, TransactionCategory.INTERNAL_TRANSFER),
      ],
      range,
    );
    expect(plot?.count).toBe(2);
    expect(plot?.max).toBe(100);
    expect(plot?.points[1].amount).toBe(100);
    expect(plot?.largest[0].amount).toBe(100);
    expect(spendingScatter([], range)).toBeNull();
  });
});
