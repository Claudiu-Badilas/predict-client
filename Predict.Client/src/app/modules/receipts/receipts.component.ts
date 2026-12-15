import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReceiptsStore } from 'src/app/modules/receipts/stores/receipts.store';
import { TransactionsStore } from 'src/app/modules/transaction/stores/transactions.store';
import { PlatformToggleComponent } from 'src/app/shared/components/platform-toggle/platform-toggle.component';
import { SearchInputComponent } from 'src/app/shared/components/search-input/search-input.component';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import {
  MostCommonProductsComponent,
  ReceiptSortMode,
} from './receipts-products/components/most-common-products/most-common-products.component';
import { ReceiptInsightsComponent } from './components/receipt-insights/receipt-insights.component';

@Component({
  selector: 'p-receipts',
  imports: [
    CommonModule,
    PlatformToggleComponent,
    SearchInputComponent,
    TopBarComponent,
    MostCommonProductsComponent,
    ReceiptInsightsComponent,
  ],
  templateUrl: './receipts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./receipts.component.scss'],
})
export class ReceiptsComponent {
  private readonly receiptsStore = inject(ReceiptsStore);
  private readonly transactionsStore = inject(TransactionsStore);
  startDate = this.receiptsStore.startDate;
  endDate = this.receiptsStore.endDate;
  viewMode = this.receiptsStore.receiptsView.viewMode;
  searchTerm = this.receiptsStore.receiptsView.searchTerm;
  receipts = this.receiptsStore.availableReceipts;
  transactions = this.transactionsStore.transactions;
  receiptSortMode = signal<ReceiptSortMode>('newest');
  sortLabel = computed(() =>
    this.receiptSortMode().startsWith('amount') ? 'Amount' : 'Date',
  );
  sortIsAscending = computed(
    () =>
      this.receiptSortMode() === 'oldest' ||
      this.receiptSortMode() === 'amount-asc',
  );
  sortButtonLabel = computed(() => {
    switch (this.receiptSortMode()) {
      case 'newest':
        return 'Date descending, newest first. Click for date ascending.';
      case 'oldest':
        return 'Date ascending, oldest first. Click for amount descending.';
      case 'amount-desc':
        return 'Amount descending, largest first. Click for amount ascending.';
      case 'amount-asc':
        return 'Amount ascending, smallest first. Click for date descending.';
    }
  });

  readonly selectedViewLabel = computed(() => {
    const viewMode = this.viewMode();
    if (viewMode === 'all') return 'All';
    if (viewMode === 'yearly') return 'Yearly';
    return 'Monthly';
  });

  constructor() {
    this.receiptsStore.loadReceipts();
    this.transactionsStore.loadTransactions();
  }

  onToggle(value: string): void {
    this.receiptsStore.setReceiptsViewMode(
      value.toLowerCase() as 'all' | 'monthly' | 'yearly',
    );
  }

  toggleDateSort(): void {
    this.receiptSortMode.update((mode) =>
      mode === 'newest' ? 'oldest' : 'newest',
    );
  }

  toggleAmountSort(): void {
    this.receiptSortMode.update((mode) =>
      mode === 'amount-desc' ? 'amount-asc' : 'amount-desc',
    );
  }

  cycleSortMode(): void {
    this.receiptSortMode.update((mode) => {
      switch (mode) {
        case 'newest':
          return 'oldest';
        case 'oldest':
          return 'amount-desc';
        case 'amount-desc':
          return 'amount-asc';
        case 'amount-asc':
          return 'newest';
      }
    });
  }

  handleRangeChange(value: any): void {
    this.receiptsStore.setDateRange(value.startDate, value.endDate);
  }

  onSearch(value: string): void {
    this.receiptsStore.setSearchTerm(value);
  }
}
