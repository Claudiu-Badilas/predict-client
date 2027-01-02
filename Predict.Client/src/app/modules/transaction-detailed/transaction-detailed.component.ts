import { DatePipe } from '@angular/common';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { dateFromQuery } from '../transaction/transaction-detail-navigation.utils';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TransactionViewToggleComponent } from '../transaction/components/transaction-view-toggle/transaction-view-toggle.component';
import { catchError, defer, finalize, map, of, startWith } from 'rxjs';
import { TopBarComponent } from '../../shared/components/top-bar/top-bar.component';
import { DropdownSelectComponent } from '../../shared/components/dropdown-select/dropdown-select.component';
import { RangeSelectorComponent } from '../../shared/components/date-range-picker/date-range-picker.component';
import { DateRangePicker } from '../../shared/components/date-range-picker/models/date-range-picker.model';
import { PlatformToggleComponent } from '../../shared/components/platform-toggle/platform-toggle.component';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { NumberFormatPipe } from '../../shared/pipes/number-format.pipe';
import { LayoutStore } from '../../store/layout.store';
import {
  donutChartOptions,
  trendChartOptions,
  spendingSplineChartOptions,
} from '../../shared/financial-analytics/dashboard-chart-options';
import {
  buildChart,
  chartInterval,
  dashboardRange,
  dashboardYears,
  DashboardRange,
  inRange,
} from '../../shared/financial-analytics/dashboard-range.utils';
import {
  donutSegments,
  spendingScatter,
} from '../../shared/financial-analytics/dashboard-visuals.utils';
import {
  currencyKey,
  summarizeActivity,
  transactionDate,
} from '../../shared/financial-analytics/dashboard.utils';
import { isIgnoredTransaction } from '../transaction/models/transactions.model';
import {
  TransactionService,
  TransactionData,
} from '../transaction/services/transaction.service';

type LoadState = {
  status: 'loading' | 'ready' | 'error';
  data: TransactionData;
};
const emptyData: TransactionData = { transactions: [], economii: [] };

@Component({
  selector: 'p-transaction-detailed',
  imports: [
    TransactionViewToggleComponent,
    TopBarComponent,
    RangeSelectorComponent,
    DropdownSelectComponent,
    HighchartWrapperComponent,
    PlatformToggleComponent,
    NumberFormatPipe,
    DatePipe,
  ],
  templateUrl: './transaction-detailed.component.html',
  styleUrl: './transaction-detailed.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionDetailedComponent {
  private readonly service = inject(TransactionService);
  private readonly layoutStore = inject(LayoutStore);
  private readonly route = inject(ActivatedRoute);
  private readonly today = new Date();
  readonly minimumDate = new Date(1900, 0, 1);
  readonly maximumDate = new Date(
    this.today.getFullYear(),
    this.today.getMonth(),
    this.today.getDate(),
  );
  readonly period = signal<DashboardRange>('six-months');
  readonly customStart = signal<Date | undefined>(undefined);
  readonly customEnd = signal<Date | null>(null);
  readonly range = computed(() =>
    dashboardRange(
      this.period(),
      this.today,
      this.customStart(),
      this.customEnd(),
    ),
  );
  readonly load = toSignal(
    defer(() => {
      this.layoutStore.beginOperation();
      return this.service.getTransactions(this.minimumDate, this.today).pipe(
        map((data): LoadState => ({ status: 'ready', data })),
        catchError(() => of<LoadState>({ status: 'error', data: emptyData })),
        startWith<LoadState>({ status: 'loading', data: emptyData }),
        finalize(() => this.layoutStore.endOperation()),
      );
    }),
    { initialValue: { status: 'loading', data: emptyData } as LoadState },
  );
  readonly rangeOptions = computed<{ value: DashboardRange; label: string }[]>(
    () => {
      const data = this.load().data;
      const years = dashboardYears(
        [...data.transactions, ...data.economii].map(transactionDate),
        this.today,
      );
      return [
        { value: 'last-month', label: 'Last month' },
        { value: 'three-months', label: 'Last 3 months' },
        { value: 'six-months', label: 'Last 6 months' },
        { value: 'twelve-months', label: 'Last 12 months' },
        { value: 'twenty-four-months', label: 'Last 24 months' },
        ...years.map((year): { value: DashboardRange; label: string } => ({
          value: `year-${year}`,
          label: String(year),
        })),
        { value: 'all', label: 'All data' },
      ];
    },
  );

  readonly selectedAccount = signal('main');
  readonly allTransactions = computed(() =>
    [
      ...this.load().data.transactions.map((transaction) => ({
        transaction,
        account: transaction.account?.trim().toLowerCase() || 'main',
      })),
      ...this.load().data.economii.map((transaction) => ({
        transaction,
        account: transaction.account?.trim().toLowerCase() || 'economii',
      })),
    ].filter(({ transaction }) =>
      inRange(transactionDate(transaction), this.range()),
    ),
  );
  readonly accounts = computed(() => {
    const others = [
      ...new Set(this.allTransactions().map((item) => item.account)),
    ]
      .filter((account) => account !== 'main')
      .sort((a, b) =>
        a === 'economii' ? -1 : b === 'economii' ? 1 : a.localeCompare(b),
      );
    return ['main', ...others];
  });
  readonly activeAccount = computed(() =>
    this.accounts().includes(this.selectedAccount())
      ? this.selectedAccount()
      : 'main',
  );
  readonly accountOptions = computed(() =>
    this.accounts().map((account) =>
      account === 'main'
        ? 'Main'
        : account === 'economii'
          ? 'Economii'
          : account,
    ),
  );
  readonly selectedAccountLabel = computed(() =>
    this.activeAccount() === 'main'
      ? 'Main'
      : this.activeAccount() === 'economii'
        ? 'Economii'
        : this.activeAccount(),
  );
  readonly periodOptions = computed(() => [
    ...(this.period() === 'custom' ? ['Custom range'] : []),
    ...this.rangeOptions().map((option) => option.label),
  ]);
  readonly selectedPeriodLabel = computed(() =>
    this.period() === 'custom'
      ? 'Custom range'
      : (this.rangeOptions().find((option) => option.value === this.period())
          ?.label ?? 'Date range'),
  );

  readonly accountTransactions = computed(() =>
    this.allTransactions()
      .filter((item) => item.account === this.activeAccount())
      .map((item) => item.transaction),
  );
  readonly transactions = computed(() =>
    this.accountTransactions().filter(
      (transaction) =>
        !isIgnoredTransaction(transaction, this.activeAccount() === 'main'),
    ),
  );
  readonly chartTransactions = computed(() =>
    [
      ...this.load().data.transactions.map((transaction) => ({
        transaction,
        account: transaction.account?.trim().toLowerCase() || 'main',
      })),
      ...this.load().data.economii.map((transaction) => ({
        transaction,
        account: transaction.account?.trim().toLowerCase() || 'economii',
      })),
    ]
      .filter(
        ({ account, transaction }) =>
          account === this.activeAccount() &&
          !isIgnoredTransaction(transaction, account === 'main') &&
          (this.currency() === null ||
            currencyKey(transaction.currency) === this.currency()),
      )
      .map(({ transaction }) => transaction),
  );
  readonly currencies = computed(() =>
    [
      ...new Set(
        this.accountTransactions().map((item) => currencyKey(item.currency)),
      ),
    ].sort(),
  );
  readonly currency = computed(() =>
    this.currencies().length > 1
      ? null
      : (this.currencies()[0] ?? 'Unspecified'),
  );
  readonly summary = computed(() =>
    summarizeActivity(
      this.currency() === null ? [] : this.transactions(),
      [],
      [],
      'all',
      this.currency() ?? 'Unspecified',
      false,
    ),
  );
  readonly chartDisplay = signal<'bars' | 'lines'>('bars');
  readonly chartDisplayOptions = [
    {
      label: 'Bar chart',
      value: 'bars',
      iconPath: 'assets/icons/column-chart.svg',
    },
    {
      label: 'Line chart',
      value: 'lines',
      iconPath: 'assets/icons/line-chart.svg',
    },
  ];

  selectChartDisplay(value: string): void {
    if (value === 'bars' || value === 'lines') this.chartDisplay.set(value);
  }
  readonly cashFlowChart = computed(() =>
    this.currency() === null
      ? []
      : buildChart(
          this.chartTransactions(),
          [],
          this.chartRange(),
          'cash-flow',
          this.today,
          false,
          true,
          true,
          chartInterval(this.range(), this.transactions().map(transactionDate)),
        ),
  );
  readonly chartRange = computed(() => {
    const range = this.range();
    const interval = chartInterval(
      range,
      this.transactions().map(transactionDate),
    );
    const now = this.today;
    const hasCurrentMonthData = this.chartTransactions().some((transaction) => {
      const date = transactionDate(transaction);
      return (
        date?.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    });
    const isRollingPeriod = [
      'three-months',
      'six-months',
      'twelve-months',
      'twenty-four-months',
    ].includes(this.period());
    return interval === 'Monthly' &&
      range.start &&
      isRollingPeriod &&
      !hasCurrentMonthData
      ? {
          ...range,
          start: new Date(
            range.start.getFullYear(),
            range.start.getMonth() - 1,
            1,
          ),
        }
      : range;
  });
  readonly chartInterval = computed(() => {
    const interval = chartInterval(
      this.range(),
      this.transactions().map(transactionDate),
    );
    return interval === 'Weekly' ? 'Daily' : interval;
  });
  readonly cashFlowOptions = computed(() =>
    trendChartOptions(this.cashFlowChart(), 'cash-flow', this.chartDisplay()),
  );
  readonly donut = computed(() =>
    donutSegments(this.summary().topCategories, this.summary().spending),
  );
  readonly donutOptions = computed(() => donutChartOptions(this.donut()));
  readonly scatter = computed(() =>
    this.currency() === null
      ? null
      : spendingScatter(
          this.transactions(),
          this.range(),
          this.donut().segments,
          false,
        ),
  );
  readonly scatterOptions = computed(() => {
    const plot = this.scatter();
    return plot ? spendingSplineChartOptions(plot) : null;
  });
  readonly categories = computed(() => {
    if (this.currency() === null) return [];
    const totals = new Map<string, number>();
    for (const item of this.transactions()) {
      if ((item.amount ?? 0) >= 0) continue;
      const name = item.categoryLabel?.trim() || 'Other';
      totals.set(name, (totals.get(name) ?? 0) + Math.abs(item.amount ?? 0));
    }
    return [...totals]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  });
  constructor() {
    this.applyNavigation(this.route.snapshot.queryParamMap);
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => this.applyNavigation(params));
  }

  private applyNavigation(params: ParamMap): void {
    const from = dateFromQuery(params.get('from'));
    const to = dateFromQuery(params.get('to'));
    const account = params.get('account')?.trim().toLowerCase() || 'main';
    this.selectedAccount.set(account);
    if (from && to && from <= to && to <= this.maximumDate) {
      this.customStart.set(from);
      this.customEnd.set(to);
      this.period.set('custom');
    } else {
      this.customStart.set(undefined);
      this.customEnd.set(null);
      this.period.set('six-months');
    }
  }

  selectAccount(label: string): void {
    const account = label.trim().toLowerCase();
    if (this.accounts().includes(account)) this.selectedAccount.set(account);
  }

  selectPeriod(label: string): void {
    const option = this.rangeOptions().find((item) => item.label === label);
    if (option) this.period.set(option.value);
  }

  selectRange({ startDate, endDate }: DateRangePicker): void {
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime()) ||
      startDate > endDate ||
      endDate > this.today
    )
      return;
    this.customStart.set(startDate);
    this.customEnd.set(endDate);
    this.period.set('custom');
  }

  readonly startDate = computed(() => this.range().start ?? this.minimumDate);

  readonly endDate = computed(() => {
    const end = this.range().end;
    const midnight =
      end.getHours() === 0 &&
      end.getMinutes() === 0 &&
      end.getSeconds() === 0 &&
      end.getMilliseconds() === 0;
    return new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() - (midnight ? 1 : 0),
    );
  });
}
