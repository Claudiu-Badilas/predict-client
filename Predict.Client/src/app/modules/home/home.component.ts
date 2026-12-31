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
import { defer, finalize, Observable, Subscription } from 'rxjs';
import { AccessService } from '../../core/access/access.service';
import { TopBarComponent } from '../../shared/components/top-bar/top-bar.component';
import { DropdownSelectComponent } from '../../shared/components/dropdown-select/dropdown-select.component';
import { RangeSelectorComponent } from '../../shared/components/date-range-picker/date-range-picker.component';
import { DateRangePicker } from '../../shared/components/date-range-picker/models/date-range-picker.model';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { NumberFormatPipe } from '../../shared/pipes/number-format.pipe';
import { LayoutStore } from '../../store/layout.store';
import { LoanService } from '../loan/services/loan.service';
import { RepaymentSchedule } from '../loan/models/loan.model';
import {
  TransactionService,
  TransactionData,
} from '../transaction/services/transaction.service';
import { ReceiptsService } from '../receipts/services/receipts.service';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import { TransactionDomain } from '../transaction/models/transactions.model';
import { DashboardIconComponent } from './dashboard-icon.component';
import {
  currencyKey,
  monthKey,
  summarizeActivity,
  transactionDate,
} from './dashboard.utils';
import {
  buildChart,
  ChartMode,
  dashboardRange,
  DashboardRange,
  dashboardYears,
  firstActivityDay,
  inRange,
  previousRange,
} from './dashboard-range.utils';
import { donutSegments, spendingScatter } from './dashboard-visuals.utils';
import {
  donutChartOptions,
  spendingSplineChartOptions,
  trendChartOptions,
} from './dashboard-chart-options';

type Source = 'transactions' | 'receipts' | 'loans';
type Status = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  selector: 'p-home',
  imports: [
    RouterLink,
    TopBarComponent,
    DashboardIconComponent,
    DropdownSelectComponent,
    RangeSelectorComponent,
    HighchartWrapperComponent,
    NumberFormatPipe,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly access = inject(AccessService);
  private readonly injector = inject(Injector);
  private readonly layoutStore = inject(LayoutStore);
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
  readonly rangeChoice = signal<DashboardRange>('three-months');
  readonly customStart = signal<Date | null>(null);
  readonly customEnd = signal<Date | null>(null);
  readonly chartMode = signal<ChartMode>('cash-flow');
  readonly chartDisplay = signal<'bars' | 'lines'>('bars');
  private readonly today = signal(new Date());
  private readonly activityDates = computed(() => {
    const data = this.transactionData();
    return [
      ...data.transactions.map(transactionDate),
      ...data.economii.map(transactionDate),
      ...this.receipts().map((item) => item.date),
    ];
  });
  readonly minStartDate = computed(
    () => firstActivityDay(this.activityDates(), this.today()),
    { equal: (a, b) => a.getTime() === b.getTime() },
  );
  readonly rangeOptions = computed<{ value: DashboardRange; label: string }[]>(
    () => [
      { value: 'last-month', label: 'Last month' },
      { value: 'three-months', label: 'Last 3 months' },
      { value: 'six-months', label: 'Last 6 months' },
      { value: 'twelve-months', label: 'Last 12 months' },
      { value: 'twenty-four-months', label: 'Last 24 months' },
      ...dashboardYears(this.activityDates(), this.today()).map((year) => ({
        value: `year-${year}` as DashboardRange,
        label: String(year),
      })),
      { value: 'all', label: 'All data' },
    ],
  );
  readonly rangeLabels = computed(() =>
    this.rangeOptions().map((option) => option.label),
  );
  readonly selectedRangeLabel = computed(
    () =>
      this.rangeOptions().find((option) => option.value === this.rangeChoice())
        ?.label ?? '',
  );
  readonly hasErrors = computed(() =>
    Object.values(this.status()).includes('error'),
  );
  readonly range = computed(() =>
    dashboardRange(
      this.rangeChoice(),
      this.today(),
      this.customStart() ?? undefined,
      this.customEnd(),
    ),
  );
  readonly maxStartDate = computed(
    () => {
      const date = this.today();
      return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    },
    { equal: (a, b) => a.getTime() === b.getTime() },
  );
  readonly displayedStart = computed(
    () => {
      const start = this.range().start;
      const minimum = this.minStartDate();
      return start && start > minimum ? start : minimum;
    },
    { equal: (a, b) => a.getTime() === b.getTime() },
  );
  readonly displayedEnd = computed(
    () => {
      const historical =
        this.rangeChoice() === 'last-month' ||
        this.rangeChoice() === 'last-year' ||
        (this.rangeChoice().startsWith('year-') &&
          this.rangeChoice() !== `year-${this.today().getFullYear()}`) ||
        (this.rangeChoice() === 'custom' && this.customEnd() !== null);
      const date = historical
        ? new Date(this.range().end.getTime() - 1)
        : this.today();
      const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const minimum = this.minStartDate();
      return day < minimum ? minimum : day;
    },
    { equal: (a, b) => a.getTime() === b.getTime() },
  );
  readonly chartGrouping = computed(() => {
    const { start, end } = this.range();
    if (start && monthKey(start) === monthKey(new Date(end.getTime() - 1))) {
      return 'Grouped into 7-day periods.';
    }
    if (this.rangeChoice() === 'all') {
      return 'Totals across all available records.';
    }
    if (
      start &&
      (end.getFullYear() - start.getFullYear()) * 12 +
        end.getMonth() -
        start.getMonth() +
        1 >
        24
    ) {
      return 'Yearly totals.';
    }
    return 'Monthly totals.';
  });
  readonly filteredData = computed(() => {
    const data = this.transactionData();
    const range = this.range();
    return {
      transactions: data.transactions.filter((item) =>
        inRange(transactionDate(item), range),
      ),
      economii: data.economii.filter((item) =>
        inRange(transactionDate(item), range),
      ),
      receipts: this.receipts().filter((item) => inRange(item.date, range)),
    };
  });
  readonly currencies = computed(() => {
    const data = this.filteredData();
    const counts = new Map<string, number>();
    for (const item of [
      ...data.transactions,
      ...data.economii,
      ...data.receipts,
    ]) {
      const code = currencyKey(item.currency);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return [...counts.keys()].sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
    );
  });
  readonly currency = computed(() => this.currencies()[0] ?? 'Unspecified');
  readonly currencySummaries = computed(() => {
    const data = this.filteredData();
    return this.currencies().map((currency) => ({
      currency,
      summary: summarizeActivity(
        data.transactions,
        data.economii,
        data.receipts,
        'all',
        currency,
      ),
    }));
  });
  readonly summary = computed(() => {
    const data = this.filteredData();
    return summarizeActivity(
      data.transactions,
      data.economii,
      data.receipts,
      'all',
      this.currency(),
    );
  });
  readonly chart = computed(() => {
    const data = this.filteredData();
    const currency = this.currency();
    return buildChart(
      data.transactions.filter(
        (item) => currencyKey(item.currency) === currency,
      ),
      data.receipts.filter((item) => currencyKey(item.currency) === currency),
      this.range(),
      this.chartMode(),
      this.today(),
    );
  });
  readonly previousSummary = computed(() => {
    const range = previousRange(this.range());
    if (!range) return null;
    const data = this.transactionData();
    const summary = summarizeActivity(
      data.transactions.filter((item) => inRange(transactionDate(item), range)),
      [],
      this.receipts().filter((item) => inRange(item.date, range)),
      'all',
      this.currency(),
    );
    return summary.transactionCount || summary.receiptCount ? summary : null;
  });
  readonly donut = computed(() =>
    donutSegments(this.summary().topCategories, this.summary().spending),
  );
  readonly scatter = computed(() =>
    spendingScatter(
      this.filteredData().transactions.filter(
        (item) => currencyKey(item.currency) === this.currency(),
      ),
      this.range(),
      this.donut().segments,
    ),
  );
  readonly trendOptions = computed(() =>
    trendChartOptions(this.chart(), this.chartMode(), this.chartDisplay()),
  );
  readonly donutOptions = computed(() => donutChartOptions(this.donut()));
  readonly scatterOptions = computed(() => {
    const plot = this.scatter();
    return plot ? spendingSplineChartOptions(plot) : null;
  });

  changeLabel(current: number, previous: number | undefined): string | null {
    if (previous == null || previous === 0) return null;
    const change = ((current - previous) / Math.abs(previous)) * 100;
    return `${change > 0 ? '+' : ''}${NumberFormatPipe.numberFormat(change, '—', 1)}% vs previous equal-length period`;
  }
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
  readonly transactionDate = transactionDate;

  constructor() {
    const timer = setInterval(() => {
      this.today.set(new Date());
    }, 60_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.requests.unsubscribe();
    });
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

  selectPeriod(label: string): void {
    const option = this.rangeOptions().find((item) => item.label === label);
    if (!option) return;
    this.today.set(new Date());
    this.rangeChoice.set(option.value);
  }

  selectRange({ startDate, endDate }: DateRangePicker): void {
    const now = new Date();
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime()) ||
      startDate < this.minStartDate() ||
      startDate > endDate ||
      endDate > now
    )
      return;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    this.customStart.set(startDate);
    this.customEnd.set(endDate < today ? endDate : null);
    this.today.set(now);
    this.rangeChoice.set('custom');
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
    this.today.set(new Date());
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
    this.layoutStore.beginOperation();
    this.requests.add(
      defer(request)
        .pipe(finalize(() => this.layoutStore.endOperation()))
        .subscribe({
          next: (data) => {
            save(data);
            this.status.update((state) => ({ ...state, [source]: 'ready' }));
          },
          error: failed,
        }),
    );
  }
}
