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
import { ReceiptDetailsModalComponent } from 'src/app/modules/receipts/components/receipt-details-modal/receipt-details-modal.component';
import { ReceiptDomain } from 'src/app/modules/receipts/models/receipts-domain.model';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { ThemeService } from 'src/app/core/services/theme.service';
import {
  TransactionCategory,
  TransactionDomain,
  isIgnoredTransaction,
} from '../../models/transactions.model';

@Component({
  selector: 'p-transaction-feed',
  imports: [CommonModule, NumberFormatPipe],
  templateUrl: './transaction-feed.component.html',
  styleUrl: './transaction-feed.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionFeedComponent {
  private readonly modalService = inject(NgbModal);
  private readonly themeService = inject(ThemeService);
  private readonly pageSize = 100;
  private readonly visibleCount = signal(this.pageSize);
  transactions = input<TransactionDomain[]>([]);
  receipts = input<ReceiptDomain[]>([]);
  ignoreInternalTransfers = input(false);

  isIgnored(transaction: TransactionDomain): boolean {
    return isIgnoredTransaction(transaction, this.ignoreInternalTransfers());
  }
  visibleTransactions = computed(() =>
    this.transactions().slice(0, this.visibleCount()),
  );
  hasMoreTransactions = computed(
    () => this.transactions().length > this.visibleCount(),
  );
  private readonly receiptsByBrandAndAmount = computed(() => {
    const matches = new Map<string, ReceiptDomain[]>();
    for (const receipt of this.receipts()) {
      const brand = this.providerBrand(receipt.provider);
      const total = this.receiptTotal(receipt);
      if (!brand || total === null) continue;

      const key = this.receiptMatchKey(brand, total);
      const candidates = matches.get(key) ?? [];
      candidates.push(receipt);
      matches.set(key, candidates);
    }
    return matches;
  });
  searchTerm = input('');
  categorySelected = output<TransactionCategory>();
  providerSelected = output<string>();
  receiptIconPath = computed(
    () => `assets/icons/${this.themeService.iconTheme()}/receipt.svg`,
  );

  matchingReceipt(transaction: TransactionDomain): ReceiptDomain | null {
    const brand = [
      transaction.serviceProvider,
      transaction.merchantName,
      transaction.provider,
      transaction.description,
    ]
      .map((provider) => this.providerBrand(provider))
      .find((candidate): candidate is string => candidate !== null);
    if (!brand || transaction.amount === null) return null;

    const candidates = this.receiptsByBrandAndAmount().get(
      this.receiptMatchKey(brand, Math.abs(transaction.amount)),
    );
    if (!candidates?.length) return null;

    const matchingCurrency = candidates.filter(
      (receipt) =>
        !transaction.currency?.trim() ||
        !receipt.currency?.trim() ||
        transaction.currency.trim().toLocaleUpperCase() ===
          receipt.currency.trim().toLocaleUpperCase(),
    );
    if (!matchingCurrency.length) return null;
    const transactionDate =
      transaction.completionDate || transaction.registrationDate;

    return matchingCurrency.reduce((best, candidate) => {
      const bestDistance = this.dateDistance(transactionDate, best.date);
      const candidateDistance = this.dateDistance(
        transactionDate,
        candidate.date,
      );
      return candidateDistance < bestDistance ? candidate : best;
    });
  }

  openReceipt(receipt: ReceiptDomain): void {
    const modal = this.modalService.open(ReceiptDetailsModalComponent, {
      centered: true,
      size: 'lg',
      scrollable: true,
      ariaLabelledBy: 'receipt-details-title',
    });
    modal.componentInstance.receipt = receipt;
  }

  private providerBrand(provider: string | null | undefined): string | null {
    const normalized = provider?.trim().toLocaleLowerCase() ?? '';
    if (normalized.includes('lidl')) return 'lidl';
    if (normalized.includes('carrefour')) return 'carrefour';
    if (normalized.includes('kaufland')) return 'kaufland';
    return null;
  }

  private receiptTotal(receipt: ReceiptDomain): number | null {
    if (receipt.totalPrice !== null && receipt.totalPrice !== undefined) {
      return receipt.totalPrice;
    }
    if (!receipt.products.length) return null;
    return receipt.products.reduce(
      (total, product) =>
        total + (product.price ?? 0) * (product.quantity ?? 0),
      0,
    );
  }

  private receiptMatchKey(brand: string, amount: number): string {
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

  showMore(): void {
    this.visibleCount.update((count) => count + this.pageSize);
  }

  merchantLabel(transaction: TransactionDomain): string {
    return (
      transaction.serviceProvider?.trim() ||
      transaction.merchantName?.trim() ||
      transaction.provider?.trim() ||
      'Transaction'
    );
  }

  hasDistinctDescription(transaction: TransactionDomain): boolean {
    const description = transaction.description?.trim();
    if (!description) return false;
    const merchantName = this.merchantLabel(transaction).trim();
    return (
      merchantName === 'Transaction' ||
      description.toLocaleLowerCase() !== merchantName.toLocaleLowerCase()
    );
  }

  selectProvider(transaction: TransactionDomain): void {
    const provider =
      transaction.serviceProvider?.trim() ||
      transaction.merchantName?.trim() ||
      transaction.provider?.trim();
    if (provider) this.providerSelected.emit(provider);
  }

  formatDate(date: Date | null): string {
    return date
      ? new Intl.DateTimeFormat(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }).format(date)
      : 'Date unavailable';
  }

  transactionKey(transaction: TransactionDomain, index: number): string {
    return String(
      transaction.id ??
        `${transaction.completionDate?.getTime() ?? transaction.registrationDate?.getTime() ?? 0}-${index}`,
    );
  }

  getCategoryColor(category: TransactionCategory): string {
    const colors: Partial<Record<TransactionCategory, string>> = {
      [TransactionCategory.SUPERMARKET]: '#4CAF50',
      [TransactionCategory.RESTAURANT_FASTFOOD]: '#FF9800',
      [TransactionCategory.CAFE_BAKERY]: '#FFB74D',
      [TransactionCategory.DELIVERY]: '#FF5722',
      [TransactionCategory.GAS_STATION]: '#2196F3',
      [TransactionCategory.TRANSPORT]: '#795548',
      [TransactionCategory.UTILITIES]: '#9C27B0',
      [TransactionCategory.RENT]: '#8D6E63',
      [TransactionCategory.HOME_IMPROVEMENT]: '#8D6E63',
      [TransactionCategory.SHOPPING]: '#E91E63',
      [TransactionCategory.CLOTHING_ACCESSORIES]: '#EC407A',
      [TransactionCategory.ELECTRONICS]: '#26C6DA',
      [TransactionCategory.SPORTS_OUTDOOR]: '#66BB6A',
      [TransactionCategory.PHARMACY]: '#00BCD4',
      [TransactionCategory.HEALTHCARE]: '#FF4081',
      [TransactionCategory.GYM_FITNESS]: '#7C4DFF',
      [TransactionCategory.ENTERTAINMENT]: '#FFC107',
      [TransactionCategory.ONLINE_GAMING]: '#7C4DFF',
      [TransactionCategory.SUBSCRIPTION]: '#009688',
      [TransactionCategory.SALARY]: '#8BC34A',
      [TransactionCategory.RECEIVED]: '#CDDC39',
      [TransactionCategory.INTERNAL_TRANSFER]: '#BDBDBD',
      [TransactionCategory.REFUNDS]: '#4DB6AC',
      [TransactionCategory.BANK_FEES]: '#BDBDBD',
      [TransactionCategory.ATM_WITHDRAWAL]: '#EF5350',
      [TransactionCategory.MOBILE_BILL]: '#3F51B5',
      [TransactionCategory.ACCOMMODATION]: '#FF6F00',
      [TransactionCategory.EDUCATION]: '#66BB6A',
      [TransactionCategory.GIFTS]: '#EC407A',
      [TransactionCategory.TAXES_FINES]: '#F44336',
      [TransactionCategory.OTHER]: '#9E9E9E',
    };
    return colors[category] ?? '#9E9E9E';
  }

  getCategoryLabel(transaction: TransactionDomain): string {
    return transaction.categoryLabel;
  }

  highlightParts(value: string): { text: string; match: boolean }[] {
    const query = this.searchTerm().trim();
    if (!query || !value) return [{ text: value, match: false }];

    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = value.split(new RegExp(`(${escapedQuery})`, 'gi'));
    return parts.map((text) => ({
      text,
      match: text.toLocaleLowerCase() === query.toLocaleLowerCase(),
    }));
  }
}
