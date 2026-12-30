import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';

export function monthKey(date: Date | null | undefined): string | null {
  if (!date || !Number.isFinite(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function transactionDate(transaction: TransactionDomain): Date | null {
  return transaction.completionDate ?? transaction.registrationDate;
}

export function currencyKey(currency: string | null | undefined): string {
  return currency?.trim().toUpperCase() || 'Unspecified';
}

export function formatMoney(value: number, currency?: string): string {
  const amount = new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return currency && currency !== 'Unspecified'
    ? `${amount} ${currency}`
    : amount;
}

export function summarizeActivity(
  transactions: TransactionDomain[],
  savings: TransactionDomain[],
  receipts: ReceiptDomain[],
  period: string,
  currency: string,
) {
  const matches = (date: Date | null, code: string | null | undefined) =>
    (period === 'all' || monthKey(date) === period) &&
    currencyKey(code) === currency;
  const activity = transactions.filter((item) =>
    matches(transactionDate(item), item.currency),
  );
  const savingsActivity = savings.filter((item) =>
    matches(transactionDate(item), item.currency),
  );
  const purchases = receipts.filter((item) =>
    matches(item.date, item.currency),
  );
  const financialActivity = activity.filter(
    (item) => item.category !== TransactionCategory.INTERNAL_TRANSFER,
  );
  const income = financialActivity.reduce(
    (sum, item) => sum + Math.max(item.amount ?? 0, 0),
    0,
  );
  const spending = financialActivity.reduce(
    (sum, item) => sum + Math.max(-(item.amount ?? 0), 0),
    0,
  );
  const categories = new Map<string, number>();
  for (const item of financialActivity) {
    if ((item.amount ?? 0) >= 0) continue;
    const name = item.categoryLabel?.trim() || 'Other';
    categories.set(
      name,
      (categories.get(name) ?? 0) + Math.abs(item.amount ?? 0),
    );
  }
  const topCategories = [...categories.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, amount]) => ({
      name,
      amount,
      share: spending ? (amount / spending) * 100 : 0,
    }));
  const stores = new Map<string, { total: number; count: number }>();
  for (const receipt of purchases) {
    const name = receipt.provider?.trim() || 'Unknown store';
    const entry = stores.get(name) ?? { total: 0, count: 0 };
    entry.total += receipt.totalPrice ?? 0;
    entry.count++;
    stores.set(name, entry);
  }
  const receiptTotal = purchases.reduce(
    (sum, item) => sum + (item.totalPrice ?? 0),
    0,
  );
  const pricedReceipts = purchases.filter(
    (item) => item.totalPrice != null,
  ).length;
  const newest = (a: Date | null, b: Date | null) =>
    (b?.getTime() ?? 0) - (a?.getTime() ?? 0);
  return {
    income,
    spending,
    net: income - spending,
    savingsNet: savingsActivity.reduce(
      (sum, item) => sum + (item.amount ?? 0),
      0,
    ),
    receiptTotal,
    averageReceipt: pricedReceipts ? receiptTotal / pricedReceipts : null,
    topStores: [...stores.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 3)
      .map(([name, entry]) => ({ name, ...entry })),
    discounts: purchases.reduce(
      (sum, item) => sum + (item.totalDiscount ?? 0),
      0,
    ),
    receiptCount: purchases.length,
    transactionCount: activity.length,
    topCategories,
    recentTransactions: [...activity]
      .sort((a, b) => newest(transactionDate(a), transactionDate(b)))
      .slice(0, 5),
    recentReceipts: [...purchases]
      .sort((a, b) => newest(a.date, b.date))
      .slice(0, 4),
  };
}
