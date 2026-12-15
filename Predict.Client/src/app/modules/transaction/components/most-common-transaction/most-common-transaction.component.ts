import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ElementRef,
  Component,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ScrollableDirective } from 'src/app/shared/directives/scrollable.directive';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import {
  TransactionCategory,
  TransactionDomain,
} from '../../models/transactions.model';
import { TransactionFeedComponent } from '../transaction-feed/transaction-feed.component';
import { DateRangePicker } from 'src/app/shared/components/date-range-picker/models/date-range-picker.model';
import { PlatformToggleComponent } from 'src/app/shared/components/platform-toggle/platform-toggle.component';
import { ReceiptDomain } from 'src/app/modules/receipts/models/receipts-domain.model';

type TransactionSort = 'recent' | 'oldest' | 'amount-asc' | 'amount-desc';

interface PeriodGroup {
  id: string;
  title: string;
  year: number;
  monthIndex?: number;
  totalIncome: number;
  totalExpense: number;
  difference: number;
  transactionCount: number;
  transactions: TransactionDomain[];
  isExpanded: boolean;
  month?: string;
}

interface AccountOption {
  key: string;
  label: string;
  value: string;
}

@Component({
  selector: 'p-most-common-transaction',
  imports: [
    CommonModule,
    NumberFormatPipe,
    ScrollableDirective,
    NgbTooltip,
    TransactionFeedComponent,
    PlatformToggleComponent,
  ],
  templateUrl: './most-common-transaction.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './most-common-transaction.component.scss',
})
export class MostCommonTransactionComponent {
  private readonly transactionsScroll =
    viewChild<ElementRef<HTMLElement>>('transactionsScroll');
  transactions = input<TransactionDomain[]>([]);
  receipts = input<ReceiptDomain[]>([]);
  economiiTransactions = input<TransactionDomain[]>([]);
  viewMode = input<'all' | 'monthly' | 'yearly'>('monthly');
  viewModeChange = output<'all' | 'monthly' | 'yearly'>();
  dateRangeChange = output<DateRangePicker>();

  searchTerm = signal('');
  selectedAccount = signal('');
  sortMode = signal<TransactionSort>('recent');
  sortLabel = computed(() =>
    this.sortMode().startsWith('amount') ? 'Amount' : 'Date',
  );
  sortIsAscending = computed(
    () => this.sortMode() === 'oldest' || this.sortMode() === 'amount-asc',
  );
  sortButtonLabel = computed(() => {
    switch (this.sortMode()) {
      case 'recent':
        return 'Date descending, newest first. Click for date ascending.';
      case 'oldest':
        return 'Date ascending, oldest first. Click for amount descending.';
      case 'amount-desc':
        return 'Amount descending, largest first. Click for amount ascending.';
      case 'amount-asc':
        return 'Amount ascending, smallest first. Click for date descending.';
    }
  });
  selectedCategory = signal<TransactionCategory | null>(null);
  selectedProvider = signal<string | null>(null);
  excludeInternalTransactions = signal(true);
  datasetChanged = output<string>();
  storageSettingsRequested = output<void>();

  private normalizedSearch = computed(() =>
    this.searchTerm().trim().toLowerCase(),
  );

  accountTransactions = computed(() => [
    ...this.transactions().map((transaction) => ({
      transaction,
      account: transaction.account?.trim() || 'main',
    })),
    ...this.economiiTransactions().map((transaction) => ({
      transaction,
      account: transaction.account?.trim() || 'economii',
    })),
  ]);

  accountOptions = computed(() => {
    const accounts = new Map<string, AccountOption>();
    for (const item of this.accountTransactions()) {
      const key = item.account.toLocaleLowerCase();
      if (!accounts.has(key)) {
        accounts.set(key, {
          key,
          value: item.account,
          label:
            key === 'main'
              ? 'Main'
              : key === 'economii'
                ? 'Economii'
                : item.account,
        });
      }
    }
    return Array.from(accounts.values()).sort((first, second) => {
      if (first.key === 'main') return -1;
      if (second.key === 'main') return 1;
      if (first.key === 'economii') return -1;
      if (second.key === 'economii') return 1;
      return first.label.localeCompare(second.label);
    });
  });

  activeAccount = computed(() => {
    const options = this.accountOptions();
    const selected = this.selectedAccount().toLocaleLowerCase();
    return (
      options.find((account) => account.key === selected) ??
      options.find((account) => account.key === 'main') ??
      options[0] ??
      null
    );
  });

  showEconomii = computed(() => this.activeAccount()?.key === 'economii');

  selectedTransaction = computed(() => {
    const account = this.activeAccount()?.key;
    return this.accountTransactions()
      .filter((item) => item.account.toLocaleLowerCase() === account)
      .map((item) => item.transaction)
      .filter((transaction) => this.matchesSearch(transaction));
  });

  economiiTotal = computed(() =>
    this.filteredTransactions().reduce(
      (total, transaction) => total + (transaction.amount ?? 0),
      0,
    ),
  );

  setDataset(label: string): void {
    const account = this.accountOptions().find(
      (option) => option.label === label,
    );
    if (!account) return;
    this.selectedAccount.set(account.key);
    this.datasetChanged.emit(account.key);
    this.selectedProvider.set(null);
    this.clearSearch();
    this.scrollTransactionsToTop();
  }

  filteredTransactions = computed(() => {
    const category = this.selectedCategory();
    const provider = this.selectedProvider()?.toLocaleLowerCase();
    return this.selectedTransaction().filter((transaction) => {
      if (
        this.excludeInternalTransactions() &&
        transaction.category === TransactionCategory.INTERNAL_TRANSFER
      )
        return false;
      if (category && transaction.category !== category) return false;
      if (provider) {
        const transactionProvider = (
          transaction.serviceProvider?.trim() ||
          transaction.merchantName?.trim() ||
          transaction.provider?.trim() ||
          ''
        ).toLocaleLowerCase();
        if (transactionProvider !== provider) return false;
      }
      return true;
    });
  });

  allTransactions = computed(() =>
    this.sortTransactionRecords(this.filteredTransactions()),
  );

  private expandedPeriodId = signal<string | null>(null);

  togglePeriod(period: PeriodGroup) {
    const currentExpanded = this.expandedPeriodId();
    if (currentExpanded === period.id) {
      this.expandedPeriodId.set(null);
    } else {
      this.expandedPeriodId.set(period.id);
    }
  }

  formatDay(date: Date | null): string {
    if (!date) return '';
    const month = date.toLocaleString('default', { month: 'short' });
    const day = date.getDate();
    return `${day} ${month}`;
  }

  currentPeriods = computed((): PeriodGroup[] => {
    if (this.viewMode() === 'monthly') {
      return this.groupedByMonth();
    } else if (this.viewMode() === 'yearly') {
      return this.groupedByYear();
    }
    return [];
  });

  private groupedByMonth = computed((): PeriodGroup[] => {
    const txs = this.filteredTransactions();
    if (!txs?.length) return [];

    const map = new Map<string, TransactionDomain[]>();
    for (const tx of txs) {
      const date = tx.completionDate || tx.registrationDate;
      if (!date) continue;
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tx);
    }

    return Array.from(map.entries())
      .map(([key, txs]) => {
        const [year, monthIndex] = key.split('-').map(Number);
        const month = new Date(year, monthIndex).toLocaleString('default', {
          month: 'short',
        });
        const id = `month-${year}-${monthIndex}`;

        const processedData = this.processTransactions(txs);

        return {
          id,
          title: `${month} ${year}`,
          year,
          monthIndex,
          month,
          ...processedData,
          isExpanded: this.expandedPeriodId() === id,
        };
      })
      .sort((a, b) => {
        const dateDifference =
          new Date(a.year, a.monthIndex!).getTime() -
          new Date(b.year, b.monthIndex!).getTime();
        return this.sortMode() === 'oldest'
          ? dateDifference
          : -dateDifference;
      });
  });

  private groupedByYear = computed((): PeriodGroup[] => {
    const txs = this.filteredTransactions();
    if (!txs?.length) return [];

    const map = new Map<number, TransactionDomain[]>();
    for (const tx of txs) {
      const date = tx.completionDate || tx.registrationDate;
      if (!date) continue;
      const year = date.getFullYear();
      if (!map.has(year)) map.set(year, []);
      map.get(year)!.push(tx);
    }

    return Array.from(map.entries())
      .map(([year, txs]) => {
        const id = `year-${year}`;
        const processedData = this.processTransactions(txs);

        return {
          id,
          title: `${year}`,
          year,
          ...processedData,
          isExpanded: this.expandedPeriodId() === id,
        };
      })
      .sort((a, b) =>
        this.sortMode() === 'oldest' ? a.year - b.year : b.year - a.year,
      );
  });

  private processTransactions(txs: TransactionDomain[]) {
    const totalIncome = txs
      .filter((t) => (t.amount ?? 0) > 0)
      .reduce((s, t) => s + (t.amount ?? 0), 0);

    const totalExpense = Math.abs(
      txs
        .filter((t) => (t.amount ?? 0) < 0)
        .reduce((s, t) => s + (t.amount ?? 0), 0),
    );

    return {
      totalIncome,
      totalExpense,
      difference: totalIncome - totalExpense,
      transactionCount: txs.length,
      transactions: this.sortTransactionRecords(txs),
    };
  }

  private sortTransactionRecords(
    transactions: TransactionDomain[],
  ): TransactionDomain[] {
    const dateValue = (transaction: TransactionDomain) =>
      (transaction.completionDate || transaction.registrationDate)?.getTime() ??
      0;

    return [...transactions].sort((a, b) => {
      const mode = this.sortMode();
      if (mode === 'amount-asc' || mode === 'amount-desc') {
        const amountDifference =
          Math.abs(a.amount ?? 0) - Math.abs(b.amount ?? 0);
        if (amountDifference !== 0) {
          return mode === 'amount-asc' ? amountDifference : -amountDifference;
        }
      }

      const dateDifference = dateValue(b) - dateValue(a);
      return mode === 'oldest' ? -dateDifference : dateDifference;
    });
  }

  totalIncome = computed(
    () =>
      this.filteredTransactions()
        ?.filter((tx) => (tx.amount ?? 0) > 0)
        .reduce((s, tx) => s + (tx.amount ?? 0), 0) ?? 0,
  );

  totalExpense = computed(() =>
    Math.abs(
      this.filteredTransactions()
        ?.filter((tx) => (tx.amount ?? 0) < 0)
        .reduce((s, tx) => s + (tx.amount ?? 0), 0) ?? 0,
    ),
  );

  totalTransactions = computed(() => this.filteredTransactions().length);

  selectCategory(category: TransactionCategory): void {
    this.selectedCategory.set(
      this.selectedCategory() === category ? null : category,
    );
    this.selectedProvider.set(null);
    this.scrollTransactionsToTop();
  }

  readonly selectedCategoryLabel = computed(() => {
    const category = this.selectedCategory();
    return (
      this.selectedTransaction().find(
        (transaction) => transaction.category === category,
      )?.categoryLabel ?? ''
    );
  });

  selectProvider(provider: string): void {
    const selected = this.selectedProvider()?.toLocaleLowerCase();
    this.selectedProvider.set(
      selected === provider.toLocaleLowerCase() ? null : provider,
    );
    this.selectedCategory.set(null);
    this.scrollTransactionsToTop();
  }

  clearTransactionFilter(): void {
    this.selectedCategory.set(null);
    this.selectedProvider.set(null);
    this.scrollTransactionsToTop();
  }

  private matchesSearch(transaction: TransactionDomain): boolean {
    const query = this.normalizedSearch();
    if (!query) return true;

    return [
      transaction.serviceProvider,
      transaction.merchantName,
      transaction.description,
      transaction.categoryLabel,
    ]
      .filter(Boolean)
      .some(
        (value) =>
          typeof value === 'string' && value.toLowerCase().includes(query),
      );
  }

  onSearchInput(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
    this.scrollTransactionsToTop();
  }

  toggleDateSort(): void {
    this.sortMode.update((mode) => (mode === 'oldest' ? 'recent' : 'oldest'));
    this.scrollTransactionsToTop();
  }

  toggleAmountSort(): void {
    this.sortMode.update((mode) =>
      mode === 'amount-desc' ? 'amount-asc' : 'amount-desc',
    );
    this.scrollTransactionsToTop();
  }

  cycleSortMode(): void {
    this.sortMode.update((mode) => {
      switch (mode) {
        case 'recent':
          return 'oldest';
        case 'oldest':
          return 'amount-desc';
        case 'amount-desc':
          return 'amount-asc';
        case 'amount-asc':
          return 'recent';
      }
    });
    this.scrollTransactionsToTop();
  }

  setViewMode(viewMode: 'all' | 'monthly' | 'yearly') {
    this.viewModeChange.emit(viewMode);
    this.scrollTransactionsToTop();
  }

  setViewModeFromToggle(value: string): void {
    if (value === 'all' || value === 'monthly' || value === 'yearly') {
      this.setViewMode(value);
    }
  }

  clearSearch() {
    this.searchTerm.set('');
    this.scrollTransactionsToTop();
  }

  onDateRangeChange(range: DateRangePicker): void {
    this.dateRangeChange.emit(range);
    this.scrollTransactionsToTop();
  }

  private scrollTransactionsToTop(): void {
    requestAnimationFrame(() => {
      this.transactionsScroll()?.nativeElement.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    });
  }
}
