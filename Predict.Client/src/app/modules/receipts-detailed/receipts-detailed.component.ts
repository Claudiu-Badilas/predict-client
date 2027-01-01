import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { catchError, defer, finalize, map, of, startWith } from 'rxjs';
import { ReceiptViewToggleComponent } from '../receipts/components/receipt-view-toggle/receipt-view-toggle.component';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import { ReceiptsService } from '../receipts/services/receipts.service';
import { TopBarComponent } from '../../shared/components/top-bar/top-bar.component';
import { DropdownSelectComponent } from '../../shared/components/dropdown-select/dropdown-select.component';
import { RangeSelectorComponent } from '../../shared/components/date-range-picker/date-range-picker.component';
import { DateRangePicker } from '../../shared/components/date-range-picker/models/date-range-picker.model';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { PlatformToggleComponent } from '../../shared/components/platform-toggle/platform-toggle.component';
import { NumberFormatPipe } from '../../shared/pipes/number-format.pipe';
import { dateFromQuery } from '../../shared/financial-analytics/dashboard-date-query.utils';
import { LayoutStore } from '../../store/layout.store';
import {
  buildChart,
  chartInterval,
  dashboardRange,
  DashboardRange,
  dashboardYears,
  inRange,
} from '../../shared/financial-analytics/dashboard-range.utils';
import {
  donutChartOptions,
  trendChartOptions,
} from '../../shared/financial-analytics/dashboard-chart-options';
import { donutSegments } from '../../shared/financial-analytics/dashboard-visuals.utils';
import {
  currencyKey,
  summarizeActivity,
} from '../../shared/financial-analytics/dashboard.utils';
import {
  productChartOptions,
  ReceiptBreakdown,
} from './receipts-detailed.charts';

type ReceiptLoad = {
  status: 'loading' | 'ready' | 'error';
  data: ReceiptDomain[];
};
const presets: { value: DashboardRange; label: string }[] = [
  { value: 'last-month', label: 'Last month' },
  { value: 'three-months', label: 'Last 3 months' },
  { value: 'six-months', label: 'Last 6 months' },
  { value: 'twelve-months', label: 'Last 12 months' },
  { value: 'twenty-four-months', label: 'Last 24 months' },
];

@Component({
  selector: 'p-receipts-detailed',
  imports: [
    TopBarComponent,
    ReceiptViewToggleComponent,
    DropdownSelectComponent,
    RangeSelectorComponent,
    HighchartWrapperComponent,
    PlatformToggleComponent,
    NumberFormatPipe,
  ],
  templateUrl: './receipts-detailed.component.html',
  styleUrl: './receipts-detailed.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptsDetailedComponent {
  private readonly service = inject(ReceiptsService);
  private readonly layoutStore = inject(LayoutStore);
  private readonly route = inject(ActivatedRoute);
  private readonly today = new Date();
  readonly minimumDate = new Date(1900, 0, 1);
  readonly maximumDate = new Date(
    this.today.getFullYear(),
    this.today.getMonth(),
    this.today.getDate(),
  );
  readonly period = signal<DashboardRange>('three-months');
  readonly customStart = signal<Date | undefined>(undefined);
  readonly customEnd = signal<Date | null>(null);
  readonly selectedCurrency = signal('');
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
  readonly load = toSignal(
    defer(() => {
      this.layoutStore.beginOperation();
      return this.service.getReceipts(this.minimumDate, this.today).pipe(
        map((data): ReceiptLoad => ({ status: 'ready', data })),
        catchError(() => of<ReceiptLoad>({ status: 'error', data: [] })),
        startWith<ReceiptLoad>({ status: 'loading', data: [] }),
        finalize(() => this.layoutStore.endOperation()),
      );
    }),
    { initialValue: { status: 'loading', data: [] } as ReceiptLoad },
  );
  readonly range = computed(() =>
    dashboardRange(
      this.period(),
      this.today,
      this.customStart(),
      this.customEnd(),
    ),
  );
  readonly rangeOptions = computed<{ value: DashboardRange; label: string }[]>(
    () => {
      const years = dashboardYears(
        this.load().data.map((receipt) => receipt.date),
        this.today,
      );
      const selected = this.period();
      if (selected.startsWith('year-')) {
        const year = Number(selected.slice(5));
        if (!years.includes(year)) years.push(year);
      }
      return [
        ...presets,
        ...years
          .sort((a, b) => b - a)
          .map((year): { value: DashboardRange; label: string } => ({
            value: `year-${year}`,
            label: String(year),
          })),
        { value: 'all', label: 'All data' },
      ];
    },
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
  readonly rangedReceipts = computed(() =>
    this.load().data.filter((receipt) => inRange(receipt.date, this.range())),
  );
  readonly currencies = computed(() => {
    const counts = new Map<string, number>();
    for (const receipt of this.rangedReceipts()) {
      const key = currencyKey(receipt.currency);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.keys()].sort(
      (a, b) =>
        (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b),
    );
  });
  readonly currency = computed(() =>
    this.currencies().includes(this.selectedCurrency())
      ? this.selectedCurrency()
      : (this.currencies()[0] ?? 'Unspecified'),
  );
  readonly receipts = computed(() =>
    this.rangedReceipts().filter(
      (receipt) => currencyKey(receipt.currency) === this.currency(),
    ),
  );
  readonly chartReceipts = computed(() =>
    this.load().data.filter(
      (receipt) => currencyKey(receipt.currency) === this.currency(),
    ),
  );
  readonly summary = computed(() =>
    summarizeActivity([], [], this.receipts(), 'all', this.currency()),
  );
  readonly chart = computed(() =>
    buildChart(
      [],
      this.chartReceipts(),
      this.chartRange(),
      'receipts',
      this.today,
      true,
      true,
      true,
      chartInterval(
        this.range(),
        this.receipts().map((receipt) => receipt.date),
      ),
    ),
  );
  readonly chartRange = computed(() => {
    const range = this.range();
    const interval = chartInterval(
      range,
      this.receipts().map((receipt) => receipt.date),
    );
    const now = this.today;
    const hasCurrentMonthData = this.chartReceipts().some(
      (receipt) =>
        receipt.date?.getFullYear() === now.getFullYear() &&
        receipt.date?.getMonth() === now.getMonth(),
    );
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
      this.receipts().map((receipt) => receipt.date),
    );
    return interval === 'Weekly' ? 'Daily' : interval;
  });
  readonly trendOptions = computed(() =>
    trendChartOptions(this.chart(), 'receipts', this.chartDisplay()),
  );
  readonly stores = computed(() => {
    const totals = new Map<string, ReceiptBreakdown>();
    for (const receipt of this.receipts()) {
      const name = receipt.provider?.trim() || 'Unknown store';
      const entry = totals.get(name) ?? { name, amount: 0, count: 0 };
      entry.amount += receipt.totalPrice ?? 0;
      entry.count++;
      totals.set(name, entry);
    }
    return [...totals.values()].sort(
      (a, b) => b.amount - a.amount || a.name.localeCompare(b.name),
    );
  });
  readonly storeOptions = computed(() => {
    const stores = this.stores();
    const total = stores.reduce((sum, item) => sum + item.amount, 0);
    const segments = donutSegments(stores.slice(0, 5), total).segments.map(
      (item, index) => ({
        ...item,
        name: index >= 5 ? 'Other stores' : item.name,
      }),
    );
    return donutChartOptions({ segments });
  });
  readonly products = computed(() => {
    const totals = new Map<string, ReceiptBreakdown>();
    for (const receipt of this.receipts()) {
      for (const product of receipt.products ?? []) {
        const name = product.name?.trim();
        if (!name) continue;
        const entry = totals.get(name) ?? { name, amount: 0, count: 0 };
        entry.amount += (product.price ?? 0) * (product.quantity ?? 0);
        entry.count++;
        totals.set(name, entry);
      }
    }
    return [...totals.values()].sort(
      (a, b) => b.amount - a.amount || a.name.localeCompare(b.name),
    );
  });
  readonly productOptions = computed(() =>
    productChartOptions(this.products()),
  );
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

  constructor() {
    this.applyNavigation(this.route.snapshot.queryParamMap);
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => this.applyNavigation(params));
  }

  private applyNavigation(params: ParamMap): void {
    this.selectedCurrency.set(
      params.get('currency')?.trim().toUpperCase() ?? '',
    );
    const value = params.get('period') ?? '';
    const from = dateFromQuery(params.get('from'));
    const to = dateFromQuery(params.get('to'));
    if (
      value === 'custom' &&
      from &&
      from <= this.maximumDate &&
      (!to || (from <= to && to <= this.maximumDate))
    ) {
      this.customStart.set(from);
      this.customEnd.set(to);
      this.period.set('custom');
    } else if (
      value === 'all' ||
      presets.some((option) => option.value === value) ||
      (/^year-\d{4}$/.test(value) &&
        Number(value.slice(5)) >= 1900 &&
        Number(value.slice(5)) <= this.today.getFullYear())
    ) {
      this.period.set(value as DashboardRange);
    } else {
      this.period.set('three-months');
    }
  }

  selectPeriod(label: string): void {
    const option = this.rangeOptions().find((item) => item.label === label);
    if (option) this.period.set(option.value);
  }
  selectCurrency(label: string): void {
    if (this.currencies().includes(label)) this.selectedCurrency.set(label);
  }
  selectChartDisplay(value: string): void {
    if (value === 'bars' || value === 'lines') this.chartDisplay.set(value);
  }
  selectRange({ startDate, endDate }: DateRangePicker): void {
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime()) ||
      startDate < this.minimumDate ||
      startDate > endDate ||
      endDate > this.today
    )
      return;
    this.customStart.set(startDate);
    this.customEnd.set(endDate);
    this.period.set('custom');
  }
}
