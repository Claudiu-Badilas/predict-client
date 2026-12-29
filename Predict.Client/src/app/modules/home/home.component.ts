import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { AccessService } from '../../core/access/access.service';
import { TopBarComponent } from '../../shared/components/top-bar/top-bar.component';
import { LoanService } from '../loan/services/loan.service';
import { RepaymentSchedule } from '../loan/models/loan.model';
import {
  TransactionService,
  TransactionData,
} from '../transaction/services/transaction.service';
import { ReceiptsService } from '../receipts/services/receipts.service';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import { TransactionDomain } from '../transaction/models/transactions.model';
import {
  DashboardIconComponent,
  DashboardIcon,
} from './dashboard-icon.component';
import {
  currencyKey,
  formatMoney,
  monthKey,
  summarizeActivity,
  transactionDate,
} from './dashboard.utils';

type Source = 'transactions' | 'receipts' | 'loans';
type Status = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  selector: 'p-home',
  imports: [RouterLink, TopBarComponent, DashboardIconComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly access = inject(AccessService);
  private readonly injector = inject(Injector);
  private requests = new Subscription();
  readonly hasAccess = signal(this.access.hasValidAccessKey());
  readonly keyError = signal(false);
  readonly status = signal<Record<Source, Status>>({
    transactions: 'idle',
    receipts: 'idle',
    loans: 'idle',
  });
  private readonly transactionData = signal<TransactionData>({
    transactions: [],
    economii: [],
  });
  private readonly receipts = signal<ReceiptDomain[]>([]);
  private readonly loans = signal<RepaymentSchedule[]>([]);
  private readonly periodChoice = signal<string | null>(null);
  private readonly currencyChoice = signal<string | null>(null);
  readonly loading = computed(() =>
    Object.values(this.status()).includes('loading'),
  );
  readonly hasErrors = computed(() =>
    Object.values(this.status()).includes('error'),
  );
  readonly periods = computed(() => {
    const data = this.transactionData();
    const months = [
      ...data.transactions.map((item) => monthKey(transactionDate(item))),
      ...data.economii.map((item) => monthKey(transactionDate(item))),
      ...this.receipts().map((item) => monthKey(item.date)),
    ].filter((value): value is string => value !== null);
    return [...new Set(months)].sort().reverse();
  });
  readonly currencies = computed(() => {
    const data = this.transactionData();
    const counts = new Map<string, number>();
    for (const item of [
      ...data.transactions,
      ...data.economii,
      ...this.receipts(),
    ]) {
      const code = currencyKey(item.currency);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return [...counts.keys()].sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
    );
  });
  readonly period = computed(() => {
    const choice = this.periodChoice();
    return choice && (choice === 'all' || this.periods().includes(choice))
      ? choice
      : (this.periods()[0] ?? 'all');
  });
  readonly currency = computed(() => {
    const choice = this.currencyChoice();
    return choice && this.currencies().includes(choice)
      ? choice
      : (this.currencies()[0] ?? 'Unspecified');
  });
  readonly summary = computed(() => {
    const data = this.transactionData();
    return summarizeActivity(
      data.transactions,
      data.economii,
      this.receipts(),
      this.period(),
      this.currency(),
    );
  });
  readonly latestLoan = computed(
    () =>
      [...this.loans()].sort(
        (a, b) => b.date.getTime() - a.date.getTime(),
      )[0] ?? null,
  );
  readonly loanCount = computed(() => this.loans().length);
  readonly recentSchedules = computed(() =>
    [...this.loans()]
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 3),
  );
  readonly loanPayment = computed(() => {
    const payments = this.latestLoan()?.monthlyInstalments ?? [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = payments.find((payment) => payment.paymentDate >= today);
    return upcoming
      ? { payment: upcoming, upcoming: true }
      : payments.length
        ? { payment: payments[payments.length - 1], upcoming: false }
        : null;
  });
  readonly modules: {
    title: string;
    detail: string;
    route: string;
    icon: DashboardIcon;
  }[] = [
    {
      title: 'Transactions',
      detail: 'Explore account activity',
      route: '/transactions',
      icon: 'wallet',
    },
    {
      title: 'Receipts',
      detail: 'Browse purchases and products',
      route: '/receipts',
      icon: 'receipt',
    },
    {
      title: 'Loan details',
      detail: 'Inspect repayment history',
      route: '/loan/detailed',
      icon: 'loan',
    },
    {
      title: 'Loan simulator',
      detail: 'Compare payment scenarios',
      route: '/loan/overview',
      icon: 'chart',
    },
  ];
  readonly money = formatMoney;
  readonly transactionDate = transactionDate;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.requests.unsubscribe());
    if (this.hasAccess()) this.refresh();
  }

  unlock(event: Event, field: HTMLInputElement): void {
    event.preventDefault();
    if (!this.access.saveAccessKey(field.value)) {
      this.keyError.set(true);
      return;
    }
    field.value = '';
    this.keyError.set(false);
    this.hasAccess.set(true);
    this.refresh();
  }

  selectPeriod(event: Event): void {
    this.periodChoice.set((event.target as HTMLSelectElement).value);
  }

  selectCurrency(event: Event): void {
    this.currencyChoice.set((event.target as HTMLSelectElement).value);
  }

  periodLabel(period: string): string {
    if (period === 'all') return 'All time';
    const [year, month] = period.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });
  }

  dateLabel(date: Date | null | undefined): string {
    return date && Number.isFinite(date.getTime())
      ? date.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : 'Unknown date';
  }

  refresh(): void {
    if (!this.hasAccess() || !this.access.hasValidAccessKey()) return;
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.status.set({
      transactions: 'loading',
      receipts: 'loading',
      loans: 'loading',
    });
    const start = new Date(1900, 0, 1);
    const end = new Date();
    this.load(
      'transactions',
      () => this.injector.get(TransactionService).getTransactions(start, end),
      (data) => this.transactionData.set(data),
      () => this.transactionData.set({ transactions: [], economii: [] }),
    );
    this.load(
      'receipts',
      () => this.injector.get(ReceiptsService).getReceipts(start, end),
      (data) => this.receipts.set(data),
      () => this.receipts.set([]),
    );
    this.load(
      'loans',
      () => this.injector.get(LoanService).getRepaymentSchedules(),
      (data) => this.loans.set(data),
      () => this.loans.set([]),
    );
  }

  private load<T>(
    source: Source,
    request: () => Observable<T>,
    save: (data: T) => void,
    clear: () => void,
  ): void {
    const failed = () => {
      clear();
      this.status.update((state) => ({ ...state, [source]: 'error' }));
    };
    try {
      this.requests.add(
        request().subscribe({
          next: (data) => {
            save(data);
            this.status.update((state) => ({ ...state, [source]: 'ready' }));
          },
          error: failed,
        }),
      );
    } catch {
      failed();
    }
  }
}
