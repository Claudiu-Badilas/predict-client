import { describe, expect, it } from 'vitest';
import {
  TransactionCategory,
  TransactionDomain,
} from '../../modules/transaction/models/transactions.model';
import { ReceiptDomain } from '../../modules/receipts/models/receipts-domain.model';
import { currencyKey, monthKey, summarizeActivity } from './dashboard.utils';

function transaction(
  amount: number,
  currency = 'RON',
  category = TransactionCategory.OTHER,
  month = 5,
): TransactionDomain {
  return {
    amount,
    currency,
    category,
    categoryLabel: 'Food',
    completionDate: new Date(2026, month - 1, 10),
    registrationDate: null,
  } as TransactionDomain;
}

describe('dashboard summary', () => {
  it('filters by period and currency and excludes transfers from cash flow', () => {
    const result = summarizeActivity(
      [
        transaction(1000),
        transaction(-150),
        transaction(-50, 'RON', TransactionCategory.INTERNAL_TRANSFER),
        transaction(-20, 'EUR'),
        transaction(-30, 'RON', TransactionCategory.OTHER, 4),
      ],
      [transaction(25)],
      [],
      '2026-05',
      'RON',
    );
    expect(result.income).toBe(1000);
    expect(result.spending).toBe(150);
    expect(result.net).toBe(850);
    expect(result.savingsNet).toBe(25);
    expect(result.topCategories).toEqual([
      { name: 'Food', amount: 150, share: 100 },
    ]);
  });

  it('summarizes receipts separately without counting them as spending', () => {
    const receipt = {
      date: new Date(2026, 4, 3),
      currency: 'RON',
      totalPrice: 40,
      totalDiscount: 5,
    } as ReceiptDomain;
    const result = summarizeActivity(
      [transaction(-40)],
      [],
      [receipt],
      'all',
      'RON',
    );
    expect(result.spending).toBe(40);
    expect(result.receiptTotal).toBe(40);
    expect(result.discounts).toBe(5);
    expect(result.receiptCount).toBe(1);
  });

  it('handles missing dates and normalizes currency labels', () => {
    expect(monthKey(null)).toBeNull();
    expect(monthKey(new Date(NaN))).toBeNull();
    expect(currencyKey(' ron ')).toBe('RON');
    expect(currencyKey(null)).toBe('Unspecified');
  });
});
