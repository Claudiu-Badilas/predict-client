import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Router } from '@angular/router';
import { groupDetailRange } from 'src/app/shared/financial-analytics/dashboard-date-query.utils';
import { ThemeService } from 'src/app/core/services/theme.service';
import { ReceiptDetailsModalComponent } from '../../../components/receipt-details-modal/receipt-details-modal.component';
import { TransactionDetailsModalComponent } from 'src/app/modules/transaction/components/transaction-details-modal/transaction-details-modal.component';
import { TransactionDomain } from 'src/app/modules/transaction/models/transactions.model';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { Calculator } from 'src/app/shared/utils/calculator.utils';
import { ReceiptDomain } from '../../../models/receipts-domain.model';

interface ReceiptPeriod {
  id: string;
  title: string;
  receipts: ReceiptDomain[];
  total: number;
  sortDate: number;
}

interface MatchingProduct {
  product: ReceiptDomain['products'][number];
  receipt: ReceiptDomain;
}

interface MatchingProductPeriod {
  id: string;
  title: string;
  products: MatchingProduct[];
  total: number;
  sortDate: number | null;
}

export type ReceiptSortMode =
  'newest' | 'oldest' | 'amount-asc' | 'amount-desc';

@Component({
  selector: 'p-most-common-products',
  imports: [CommonModule, NumberFormatPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './most-common-products.component.html',
  styleUrl: './most-common-products.component.scss',
})
export class MostCommonProductsComponent {
  private readonly modalService = inject(NgbModal);
  private readonly router = inject(Router);
  private readonly themeService = inject(ThemeService);
  receipts = input<ReceiptDomain[]>([]);
  transactions = input<TransactionDomain[]>([]);
  viewMode = input<'all' | 'monthly' | 'yearly'>('monthly');
  rangeStart = input<Date | null>(null);
  rangeEnd = input<Date | null>(null);
  sortMode = input<ReceiptSortMode>('newest');
  searchTerm = input('');
  productSelected = output<string>();
  selectedProvider = signal<string | null>(null);
  expandedPeriods = signal<Record<string, boolean>>({});
  transactionIconPath = computed(
    () => `assets/icons/${this.themeService.iconTheme()}/wallet.svg`,
  );

  private readonly transactionsByBrandAndAmount = computed(() => {
    const matches = new Map<string, TransactionDomain[]>();
    for (const transaction of this.transactions()) {
      const brand = this.transactionBrand(transaction);
      if (!brand || transaction.amount === null) continue;

      const key = this.matchKey(brand, Math.abs(transaction.amount));
      const candidates = matches.get(key) ?? [];
      candidates.push(transaction);
      matches.set(key, candidates);
    }
    return matches;
  });

  filteredReceipts = computed(() => {
    const selectedProvider = this.selectedProvider()?.toLocaleLowerCase();
    if (!selectedProvider) return this.receipts();

    return this.receipts().filter(
      (receipt) =>
        receipt.provider?.trim().toLocaleLowerCase() === selectedProvider,
    );
  });

  matchingProducts = computed(() => {
    const terms = this.searchTerm()
      .split(',')
      .map((term) => term.trim().toLocaleLowerCase())
      .filter(Boolean);
    if (!terms.length) return [];

    const matches = this.filteredReceipts().flatMap((receipt) =>
      receipt.products
        .filter((product) =>
          terms.some((term) => product.name.toLocaleLowerCase().includes(term)),
        )
        .map((product) => ({ product, receipt })),
    );

    const mode = this.sortMode();
    return matches.sort((first, second) => {
      if (mode === 'amount-asc' || mode === 'amount-desc') {
        const amountDifference =
          (first.product.price ?? 0) * (first.product.quantity ?? 0) -
          (second.product.price ?? 0) * (second.product.quantity ?? 0);
        if (amountDifference !== 0) {
          return mode === 'amount-asc' ? amountDifference : -amountDifference;
        }
      }

      const dateDifference =
        (second.receipt.date?.getTime() ?? 0) -
        (first.receipt.date?.getTime() ?? 0);
      return mode === 'oldest' ? -dateDifference : dateDifference;
    });
  });

  matchingProductsTotal = computed(() =>
    this.matchingProducts().reduce(
      (total, match) =>
        total + (match.product.price ?? 0) * (match.product.quantity ?? 0),
      0,
    ),
  );

  matchingProductPeriods = computed((): MatchingProductPeriod[] => {
    const groups = new Map<string, MatchingProduct[]>();
    const groupByYear = this.viewMode() === 'yearly';

    for (const match of this.matchingProducts()) {
      const date = match.receipt.date;
      const key = date
        ? groupByYear
          ? `${date.getFullYear()}`
          : `${date.getFullYear()}-${date.getMonth()}`
        : 'undated';
      const group = groups.get(key) ?? [];
      group.push(match);
      groups.set(key, group);
    }

    return Array.from(groups.entries())
      .map(([key, products]) => {
        const [year, monthIndex] = key.split('-').map(Number);
        const title =
          key === 'undated'
            ? 'Date unavailable'
            : groupByYear
              ? key
              : new Date(year, monthIndex).toLocaleString('default', {
                  month: 'short',
                  year: 'numeric',
                });

        return {
          id: `${groupByYear ? 'year' : 'month'}-${key}`,
          title,
          products,
          total: products.reduce(
            (sum, match) =>
              sum + (match.product.price ?? 0) * (match.product.quantity ?? 0),
            0,
          ),
          sortDate:
            key === 'undated'
              ? null
              : new Date(year, groupByYear ? 0 : monthIndex, 1).getTime(),
        };
      })
      .sort((first, second) =>
        this.comparePeriodDates(first.sortDate, second.sortDate),
      );
  });

  totalRevenue = computed(() =>
    this.filteredReceipts().reduce(
      (total, receipt) => total + this.receiptTotal(receipt),
      0,
    ),
  );

  receiptFrequency = computed(() => this.filteredReceipts().length);

  openPeriodDetails(period: { sortDate: number | null }): void {
    if (period.sortDate === null || !Number.isFinite(period.sortDate)) return;
    const date = new Date(period.sortDate);
    const range = groupDetailRange(
      date.getFullYear(),
      this.viewMode() === 'yearly' ? undefined : date.getMonth(),
      this.rangeStart(),
      this.rangeEnd(),
      new Date(),
    );
    if (range) {
      void this.router.navigate(['/receipts/detailed'], {
        queryParams: { period: 'custom', ...range },
      });
    }
  }

  allReceipts = computed(() => this.sortReceipts(this.filteredReceipts()));

  matchingTransaction(receipt: ReceiptDomain): TransactionDomain | null {
    const brand = this.providerBrand(receipt.provider);
    const total = this.receiptTotal(receipt);
    if (!brand || (receipt.totalPrice == null && !receipt.products.length)) {
      return null;
    }

    const candidates = this.transactionsByBrandAndAmount().get(
      this.matchKey(brand, total),
    );
    if (!candidates?.length) return null;

    const matchingCurrency = candidates.filter(
      (transaction) =>
        !receipt.currency?.trim() ||
        !transaction.currency?.trim() ||
        receipt.currency.trim().toLocaleUpperCase() ===
          transaction.currency.trim().toLocaleUpperCase(),
    );
    if (!matchingCurrency.length) return null;

    return matchingCurrency.reduce((best, candidate) => {
      const receiptDateDistance = this.dateDistance(
        receipt.date,
        best.completionDate || best.registrationDate,
      );
      const candidateDateDistance = this.dateDistance(
        receipt.date,
        candidate.completionDate || candidate.registrationDate,
      );
      return candidateDateDistance < receiptDateDistance ? candidate : best;
    });
  }

  openTransaction(transaction: TransactionDomain): void {
    const modal = this.modalService.open(TransactionDetailsModalComponent, {
      centered: true,
      size: 'lg',
      scrollable: true,
      ariaLabelledBy: 'transaction-details-title',
    });
    modal.componentInstance.transaction = transaction;
  }

  private transactionBrand(transaction: TransactionDomain): string | null {
    return (
      [
        transaction.serviceProvider,
        transaction.merchantName,
        transaction.provider,
        transaction.description,
      ]
        .map((provider) => this.providerBrand(provider))
        .find((brand): brand is string => brand !== null) ?? null
    );
  }

  private matchKey(brand: string, amount: number): string {
    return `${brand}:${Math.round(amount * 100)}`;
  }

  private dateDistance(first: Date | null, second: Date | null): number {
    if (!first || !second) return Number.MAX_SAFE_INTEGER;
    const firstDay = Date.UTC(
      first.getFullYear(),
      first.getMonth(),
      first.getDate(),
    );
    const secondDay = Date.UTC(
      second.getFullYear(),
      second.getMonth(),
      second.getDate(),
    );
    return Math.abs(firstDay - secondDay);
  }

  selectProvider(provider: string): void {
    const normalizedProvider = provider.trim().toLocaleLowerCase();
    if (!normalizedProvider) return;

    this.selectedProvider.update((current) =>
      current?.toLocaleLowerCase() === normalizedProvider
        ? null
        : provider.trim(),
    );
  }

  clearProviderSelection(): void {
    this.selectedProvider.set(null);
  }

  isProviderSelected(provider: string | null | undefined): boolean {
    return (
      !!provider?.trim() &&
      this.selectedProvider()?.toLocaleLowerCase() ===
        provider.trim().toLocaleLowerCase()
    );
  }

  providerInitial(provider: string | null | undefined): string {
    return provider?.trim().charAt(0).toLocaleUpperCase() || 'R';
  }

  providerHue(provider: string | null | undefined): number {
    const normalized = provider?.trim().toLocaleLowerCase() || 'receipt';
    let hash = 2166136261;
    for (let index = 0; index < normalized.length; index++) {
      hash = Math.imul(hash ^ normalized.charCodeAt(index), 16777619);
    }
    return (hash >>> 0) % 360;
  }

  providerBrand(provider: string | null | undefined): string | null {
    const normalized = provider?.trim().toLocaleLowerCase() ?? '';
    if (normalized.includes('lidl')) return 'lidl';
    if (normalized.includes('carrefour')) return 'carrefour';
    if (normalized.includes('kaufland')) return 'kaufland';
    return null;
  }

  productSummary(receipt: ReceiptDomain): string {
    const names = receipt.products
      .slice(0, 3)
      .map((product) => product.name)
      .filter(Boolean);
    if (!names.length) return 'No item details';

    const remaining = receipt.products.length - names.length;
    return `${names.join(', ')}${remaining > 0 ? ` +${remaining} more` : ''}`;
  }

  highlightParts(value: string): { text: string; match: boolean }[] {
    const terms = this.searchTerm()
      .split(',')
      .map((term) => term.trim())
      .filter(Boolean)
      .sort((first, second) => second.length - first.length);
    if (!terms.length || !value) return [{ text: value, match: false }];

    const escapedTerms = terms.map((term) =>
      term.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&'),
    );
    const parts = value.split(new RegExp(`(${escapedTerms.join('|')})`, 'gi'));
    return parts.map((text) => ({
      text,
      match: terms.some(
        (term) => text.toLocaleLowerCase() === term.toLocaleLowerCase(),
      ),
    }));
  }

  currentPeriods = computed((): ReceiptPeriod[] => {
    const groups = new Map<string, ReceiptDomain[]>();
    const groupByYear = this.viewMode() === 'yearly';

    for (const receipt of this.filteredReceipts()) {
      if (!receipt.date) continue;
      const year = receipt.date.getFullYear();
      const month = receipt.date.getMonth();
      const key = groupByYear ? `${year}` : `${year}-${month}`;
      const group = groups.get(key) ?? [];
      group.push(receipt);
      groups.set(key, group);
    }

    return Array.from(groups.entries())
      .map(([key, receipts]) => {
        const [year, monthIndex] = key.split('-').map(Number);
        const title = groupByYear
          ? `${year}`
          : new Date(year, monthIndex).toLocaleString('default', {
              month: 'short',
              year: 'numeric',
            });
        return {
          id: `${groupByYear ? 'year' : 'month'}-${key}`,
          title,
          receipts: this.sortReceipts(receipts),
          total: receipts.reduce(
            (sum, receipt) => sum + this.receiptTotal(receipt),
            0,
          ),
          sortDate: new Date(year, groupByYear ? 0 : monthIndex, 1).getTime(),
        };
      })
      .sort((first, second) =>
        this.comparePeriodDates(first.sortDate, second.sortDate),
      );
  });

  openReceipt(receipt: ReceiptDomain): void {
    const modal = this.modalService.open(ReceiptDetailsModalComponent, {
      centered: true,
      size: 'lg',
      scrollable: true,
      ariaLabelledBy: 'receipt-details-title',
    });
    modal.componentInstance.receipt = receipt;
    modal.componentInstance.allowProductSelection = true;
    void modal.result.then(
      (result: { productName?: string } | undefined) => {
        if (result?.productName) this.selectProduct(result.productName);
      },
      (): void => {},
    );
  }

  selectProduct(productName: string): void {
    this.productSelected.emit(productName);
  }

  receiptTotal(receipt: ReceiptDomain): number {
    if (receipt.totalPrice !== null && receipt.totalPrice !== undefined) {
      return receipt.totalPrice;
    }
    return receipt.products.reduce(
      (sum, product) => sum + (product.price ?? 0) * (product.quantity ?? 0),
      0,
    );
  }

  formatDay(date: Date | null): string {
    return date
      ? date.toLocaleDateString('default', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '';
  }

  isPeriodExpanded(periodId: string): boolean {
    return this.expandedPeriods()[periodId] ?? false;
  }

  togglePeriod(periodId: string): void {
    this.expandedPeriods.update((expanded) => ({
      ...expanded,
      [periodId]: !expanded[periodId],
    }));
  }

  getTotalItems(receipt: ReceiptDomain): number {
    return Calculator.sum(
      receipt.products.map((product) =>
        product.quantityType === 'BUC' ? (product.quantity ?? 0) : 1,
      ),
    );
  }

  private sortReceipts(receipts: ReceiptDomain[]): ReceiptDomain[] {
    const mode = this.sortMode();
    return [...receipts].sort((first, second) => {
      if (mode === 'amount-asc' || mode === 'amount-desc') {
        const amountDifference =
          this.receiptTotal(first) - this.receiptTotal(second);
        if (amountDifference !== 0) {
          return mode === 'amount-asc' ? amountDifference : -amountDifference;
        }
      }

      const dateDifference =
        (second.date?.getTime() ?? 0) - (first.date?.getTime() ?? 0);
      return mode === 'oldest' ? -dateDifference : dateDifference;
    });
  }

  private comparePeriodDates(
    firstDate: number | null,
    secondDate: number | null,
  ): number {
    if (firstDate === null) return secondDate === null ? 0 : 1;
    if (secondDate === null) return -1;

    return this.sortMode() === 'oldest'
      ? firstDate - secondDate
      : secondDate - firstDate;
  }
}
