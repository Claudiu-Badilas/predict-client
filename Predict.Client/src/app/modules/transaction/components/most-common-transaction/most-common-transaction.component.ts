import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  ChangeDetectionStrategy,
  ElementRef,
  Component,
  computed,
  input,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import {
  TransactionCategory,
  TransactionDomain,
  isIgnoredTransaction,
} from '../../models/transactions.model';
import { groupDetailRange } from '../../transaction-detail-navigation.utils';
import { TransactionFeedComponent } from '../transaction-feed/transaction-feed.component';
import { DateRangePicker } from 'src/app/shared/components/date-range-picker/models/date-range-picker.model';
import { DropdownSelectComponent } from 'src/app/shared/components/dropdown-select/dropdown-select.component';
import { ReceiptDomain } from 'src/app/modules/receipts/models/receipts-domain.model';

type TransactionSort =
  | 'recent'
  | 'oldest'
  | 'amount-asc'
  | 'amount-desc'
  | 'category-most'
  | 'category-fewest'
  | 'category-asc'
  | 'category-desc';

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
    TransactionFeedComponent,
    DropdownSelectComponent,
  ],
  templateUrl: './most-common-transaction.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './most-common-transaction.component.scss',
})
export class MostCommonTransactionComponent {
  private readonly router = inject(Router);
  readonly rangeStart = input<Date | null>(null);
  readonly rangeEnd = input<Date | null>(null);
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
  selectedCategory = signal<TransactionCategory | null>(null);
  selectedProvider = signal<string | null>(null);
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

  ignoreInternalTransfers = computed(
    () => this.activeAccount()?.key === 'main',
  );

  private readonly includedTransactions = computed(() =>
    this.filteredTransactions().filter(
      (transaction) =>
        !isIgnoredTransaction(transaction, this.ignoreInternalTransfers()),
    ),
  );

  economiiTotal = computed(() =>
    this.includedTransactions().reduce(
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

  openPeriodDetails(period: PeriodGroup): void {
    const range = groupDetailRange(
      period.year,
      period.monthIndex,
      this.rangeStart(),
      this.rangeEnd(),
      new Date(),
    );
    if (!range) return;
    void this.router.navigate(['/transactions/detailed'], {
      queryParams: { ...range, account: this.activeAccount()?.key ?? 'main' },
    });
  }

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
        return this.sortMode() === 'oldest' ? dateDifference : -dateDifference;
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
    const included = txs.filter(
      (transaction) =>
        !isIgnoredTransaction(transaction, this.ignoreInternalTransfers()),
    );
    const totalIncome = included
      .filter((t) => (t.amount ?? 0) > 0)
      .reduce((s, t) => s + (t.amount ?? 0), 0);

    const totalExpense = Math.abs(
      included
        .filter((t) => (t.amount ?? 0) < 0)
        .reduce((s, t) => s + (t.amount ?? 0), 0),
    );

    return {
      totalIncome,
      totalExpense,
      difference: totalIncome - totalExpense,
      transactionCount: included.length,
      transactions: this.sortTransactionRecords(txs),
    };
  }

  private sortTransactionRecords(
    transactions: TransactionDomain[],
  ): TransactionDomain[] {
    const mode = this.sortMode();
    const categories = new Map<
      TransactionCategory,
      { count: number; label: string }
    >();
    if (mode.startsWith('category-')) {
      for (const transaction of transactions) {
        const category = categories.get(transaction.category);
        if (category) {
          category.count++;
        } else {
          categories.set(transaction.category, {
            count: 1,
            label: transaction.categoryLabel || transaction.category,
          });
        }
      }
    }
    const dateValue = (transaction: TransactionDomain) =>
      (transaction.completionDate || transaction.registrationDate)?.getTime() ??
      0;

    return [...transactions].sort((a, b) => {
      if (mode.startsWith('category-')) {
        const first = categories.get(a.category)!;
        const second = categories.get(b.category)!;
        if (a.category !== b.category) {
          if (mode === 'category-most' || mode === 'category-fewest') {
            const countDifference = first.count - second.count;
            if (countDifference !== 0) {
              return mode === 'category-most'
                ? -countDifference
                : countDifference;
            }
          }
          const labelDifference =
            first.label.localeCompare(second.label, undefined, {
              sensitivity: 'base',
            }) || a.category.localeCompare(b.category);
          return mode === 'category-desc' ? -labelDifference : labelDifference;
        }
      }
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
      this.includedTransactions()
        .filter((tx) => (tx.amount ?? 0) > 0)
        .reduce((s, tx) => s + (tx.amount ?? 0), 0) ?? 0,
  );

  totalExpense = computed(() =>
    Math.abs(
      this.includedTransactions()
        .filter((tx) => (tx.amount ?? 0) < 0)
        .reduce((s, tx) => s + (tx.amount ?? 0), 0) ?? 0,
    ),
  );

  totalTransactions = computed(() => this.includedTransactions().length);

  readonly accountLabels = computed(() =>
    this.accountOptions().map((account) => account.label),
  );
  readonly sortOptions = [
    'Newest',
    'Oldest',
    'Highest',
    'Lowest',
    'Most per category',
    'Fewest per category',
    'Category A–Z',
    'Category Z–A',
  ];
  private readonly sortModes: TransactionSort[] = [
    'recent',
    'oldest',
    'amount-desc',
    'amount-asc',
    'category-most',
    'category-fewest',
    'category-asc',
    'category-desc',
  ];
  readonly selectedSortOption = computed(
    () => this.sortOptions[this.sortModes.indexOf(this.sortMode())],
  );

  setSortOption(label: string): void {
    const mode = this.sortModes[this.sortOptions.indexOf(label)];
    if (mode) this.setSortMode(mode);
  }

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

  setSortMode(mode: string): void {
    const validMode = this.sortModes.find((option) => option === mode);
    if (validMode) {
      this.sortMode.set(validMode);
      this.scrollTransactionsToTop();
    }
  }

  toggleAmountSort(): void {
    this.sortMode.update((mode) =>
      mode === 'amount-desc' ? 'amount-asc' : 'amount-desc',
    );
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
      const results = this.transactionsScroll()?.nativeElement;
      const page = results?.closest('main');
      const controls = results?.previousElementSibling;
      if (!results || !page || !controls) return;

      const top =
        page.scrollTop +
        results.getBoundingClientRect().top -
        page.getBoundingClientRect().top -
        controls.getBoundingClientRect().height;
      page.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
  }
}
