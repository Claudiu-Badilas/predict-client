import { ReceiptViewToggleComponent } from './components/receipt-view-toggle/receipt-view-toggle.component';
import { ModuleInsightsTriggerComponent } from 'src/app/shared/components/module-insights-trigger/module-insights-trigger.component';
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
import { SearchInputComponent } from 'src/app/shared/components/search-input/search-input.component';
import { DropdownSelectComponent } from 'src/app/shared/components/dropdown-select/dropdown-select.component';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import {
  MostCommonProductsComponent,
  ReceiptSortMode,
} from './receipts-products/components/most-common-products/most-common-products.component';
import { ReceiptInsightsComponent } from './components/receipt-insights/receipt-insights.component';

@Component({
  selector: 'p-receipts',
  imports: [
    ModuleInsightsTriggerComponent,
    ReceiptViewToggleComponent,
    CommonModule,
    SearchInputComponent,
    DropdownSelectComponent,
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
  readonly periodOptions = ['All receipts', 'Month', 'Year'];
  readonly sortOptions = ['Newest ', 'Oldest ', 'Highest', 'Lowest'];
  private readonly sortModes: ReceiptSortMode[] = [
    'newest',
    'oldest',
    'amount-desc',
    'amount-asc',
  ];
  readonly selectedPeriodOption = computed(() =>
    this.viewMode() === 'all'
      ? 'All receipts'
      : this.viewMode() === 'monthly'
        ? 'Month'
        : 'Year',
  );
  readonly selectedSortOption = computed(
    () => this.sortOptions[this.sortModes.indexOf(this.receiptSortMode())],
  );

  setPeriodOption(label: string): void {
    if (label === 'All receipts') this.onToggle('all');
    else if (label === 'Month') this.onToggle('monthly');
    else if (label === 'Year') this.onToggle('yearly');
  }

  setSortOption(label: string): void {
    const mode = this.sortModes[this.sortOptions.indexOf(label)];
    if (mode) this.setSortMode(mode);
  }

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

  setSortMode(mode: string): void {
    if (
      mode === 'newest' ||
      mode === 'oldest' ||
      mode === 'amount-desc' ||
      mode === 'amount-asc'
    ) {
      this.receiptSortMode.set(mode);
    }
  }

  toggleAmountSort(): void {
    this.receiptSortMode.update((mode) =>
      mode === 'amount-desc' ? 'amount-asc' : 'amount-desc',
    );
  }

  handleRangeChange(value: any): void {
    this.receiptsStore.setDateRange(value.startDate, value.endDate);
  }

  onSearch(value: string): void {
    this.receiptsStore.setSearchTerm(value);
  }
}
