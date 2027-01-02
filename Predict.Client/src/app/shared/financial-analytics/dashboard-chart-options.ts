import Highcharts from 'highcharts';
import type { ChartBucket, ChartMode } from './dashboard-range.utils';
import type { donutSegments, spendingScatter } from './dashboard-visuals.utils';
import { NumberFormatPipe } from '../pipes/number-format.pipe';
import { SCATTER_MARKERS } from './scatter-markers';

type Donut = ReturnType<typeof donutSegments>;
type Scatter = NonNullable<ReturnType<typeof spendingScatter>>;

const firstColor = '#238a83';
const secondColor = '#d58c40';
const formatNumber = (
  value: number | string | null | undefined,
  digits = 2,
): string => NumberFormatPipe.numberFormat(value, '—', digits);
const formatAxisAmount = (value: number): string =>
  Math.abs(value) < 1000
    ? formatNumber(value, 0)
    : new Intl.NumberFormat('en', {
        notation: 'compact',
        maximumFractionDigits: 1,
      })
        .format(value)
        .toLowerCase();
const amountPointFormatter = function (this: Highcharts.Point): string {
  const amount = this.options.custom?.['amount'] ?? this.y;
  return `<span style="color:${this.color}">●</span> ${this.series.name}: <b>${formatNumber(amount)}</b><br/>`;
};
const axisNumberFormatter: Highcharts.AxisLabelsFormatterCallbackFunction =
  function () {
    return formatNumber(this.value, 0);
  };

function hiddenValueAxis(): Highcharts.YAxisOptions {
  return {
    min: 0,
    max: 100,
    tickPositions: [0, 25, 50, 75, 100],
    title: { text: null },
    labels: { enabled: false },
    gridLineWidth: 0,
  };
}

function amountAxis(
  buckets: ChartBucket[],
  stacked = false,
): Highcharts.YAxisOptions {
  const amounts = buckets
    .map((bucket) =>
      stacked
        ? bucket.first + bucket.second
        : Math.max(bucket.first, bucket.second),
    )
    .filter((amount) => amount > 0)
    .sort((a, b) => a - b);
  const maximum = buckets.reduce(
    (max, bucket) =>
      Math.max(
        max,
        stacked ? bucket.first + bucket.second : bucket.first,
        stacked ? 0 : bucket.second,
      ),
    0,
  );
  const middle = Math.floor(amounts.length / 2);
  const median =
    amounts.length % 2
      ? amounts[middle]
      : ((amounts[middle - 1] ?? 0) + (amounts[middle] ?? 0)) / 2;
  const breakFrom = median * 2;
  const breakTo = maximum * 0.8;
  return {
    min: 0,
    max: maximum || 1,
    endOnTick: false,
    maxPadding: 0,
    breaks:
      amounts.length >= 5 && maximum >= median * 4 && breakTo > breakFrom
        ? [{ from: breakFrom, to: breakTo, breakSize: maximum * 0.04 }]
        : [],
    gridLineWidth: 1,
    title: { text: null },
    labels: {
      enabled: true,
      formatter: function () {
        return formatAxisAmount(Number(this.value));
      },
    },
  };
}

function baseOptions(height: number): Highcharts.Options {
  return {
    chart: { height, spacing: [12, 8, 8, 4], animation: false },
    time: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    title: { text: '' },
    legend: { enabled: false },
    plotOptions: { series: { animation: false } },
    xAxis: { title: { text: null } },
    yAxis: {
      title: { text: null },
      min: 0,
      labels: { formatter: axisNumberFormatter },
    },
    responsive: {
      rules: [
        {
          condition: { maxWidth: 480 },
          chartOptions: {
            chart: {
              height: Math.max(180, height - 40),
              spacing: [10, 4, 6, 2],
            },
            xAxis: { labels: { style: { fontSize: '11px' } } },
            yAxis: { labels: { style: { fontSize: '11px' } } },
          },
        },
      ],
    },
  };
}

export function trendChartOptions(
  buckets: ChartBucket[],
  mode: ChartMode,
  display: 'bars' | 'lines',
): Highcharts.Options {
  const type = display === 'bars' ? 'column' : 'line';
  const names =
    mode === 'cash-flow'
      ? ['Income', 'Spending']
      : ['Receipt total', 'Discounts'];
  const stackedReceipts = mode === 'receipts' && display === 'bars';
  return {
    ...baseOptions(300),
    yAxis: amountAxis(buckets, stackedReceipts),
    ...(stackedReceipts
      ? { yAxis: { ...amountAxis(buckets, true), reversedStacks: false } }
      : {}),
    plotOptions: {
      series: { animation: false },
      column: { stacking: stackedReceipts ? 'normal' : undefined },
    },
    xAxis: {
      categories: buckets.map((bucket) => bucket.label),
      title: { text: null },
    },
    tooltip: {
      shared: true,
      pointFormatter: amountPointFormatter,
    },
    series: [
      {
        type,
        id: mode === 'cash-flow' ? 'trend-income' : 'trend-receipts',
        name: names[0],
        color: firstColor,
        data: buckets.map((bucket) => bucket.first),
      },
      {
        type,
        id: mode === 'cash-flow' ? 'trend-spending' : 'trend-discounts',
        name: names[1],
        color: secondColor,
        data: buckets.map((bucket) => bucket.second),
      },
    ] as Highcharts.SeriesOptionsType[],
  };
}

export function donutChartOptions(donut: Donut): Highcharts.Options {
  return {
    ...baseOptions(300),
    chart: { height: 300, spacing: [12, 12, 12, 12], animation: false },
    responsive: {
      rules: [
        {
          condition: { maxWidth: 480 },
          chartOptions: { chart: { height: 270 } },
        },
      ],
    },
    xAxis: undefined,
    yAxis: undefined,
    tooltip: { enabled: false },
    series: [
      {
        type: 'pie',
        name: 'Spending',
        innerSize: '65%',
        borderWidth: 0,
        dataLabels: {
          enabled: true,
          distance: 14,
          style: {
            color: 'var(--theme-text-primary)',
            fontSize: '11px',
            textOutline: 'none',
          },
          formatter: function (this: Highcharts.Point) {
            const name = this.name
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            return `<b>${name}</b><br/>${formatNumber(this.y)} · ${formatNumber(this.percentage, 1)}%`;
          },
        },
        data: donut.segments.map((item) => ({
          name: item.name,
          y: item.amount,
          color: item.color,
        })),
      },
    ],
  };
}

export function spendingSplineChartOptions(plot: Scatter): Highcharts.Options {
  const symbols = Highcharts.SVGRenderer.prototype.symbols;
  for (const marker of SCATTER_MARKERS) {
    if (!marker.custom || !marker.points || symbols[marker.symbol]) continue;
    const points = marker.points;
    symbols[marker.symbol] = (
      x: number,
      y: number,
      width: number,
      height: number,
    ) =>
      [
        ...points.map(([px, py], index) => [
          index ? 'L' : 'M',
          x + (px / 10) * width,
          y + (py / 10) * height,
        ]),
        ['Z'],
      ] as Highcharts.SVGPathArray;
  }
  const first = plot.ticks[0].getTime();
  const last = plot.ticks[4].getTime();
  const series: Highcharts.SeriesSplineOptions[] = plot.categories.map(
    (category) => ({
      type: 'spline',
      id: `spending-category-${category.name}`,
      name: category.name,
      color: category.color,
      lineWidth: 2,
      turboThreshold: 0,
      marker: { enabled: true, radius: 5, symbol: category.marker.symbol },
      data: plot.points
        .filter((point) => point.category === category.name)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map((point) => ({
          x: point.date.getTime(),
          y: point.amount,
          name: point.category,
          custom: {
            amount: point.amount,
            category: point.category,
            transactionCount: point.transactionCount,
          },
        })),
    }),
  );
  return {
    ...baseOptions(290),
    legend: {
      enabled: true,
      align: 'center',
      verticalAlign: 'bottom',
      layout: 'horizontal',
      itemStyle: { fontSize: '11px', fontWeight: 'normal' },
      symbolWidth: 12,
    },
    xAxis: {
      type: 'datetime',
      min: first === last ? first - 43200000 : first,
      max: first === last ? last + 43200000 : last,
      tickAmount: 5,
      title: { text: null },
      labels: {
        format:
          plot.interval === 'Yearly'
            ? '{value:%Y}'
            : plot.interval === 'Monthly'
              ? '{value:%b %y}'
              : '{value:%d %b}',
      },
    },
    yAxis: amountAxis(
      plot.points.map((point) => ({
        label: '',
        first: point.amount,
        second: 0,
        firstHeight: 0,
        secondHeight: 0,
      })),
    ),
    tooltip: {
      headerFormat:
        plot.interval === 'Yearly'
          ? '{point.x:%Y}<br/>'
          : plot.interval === 'Monthly'
            ? '{point.x:%b %Y}<br/>'
            : '{point.x:%d %b %Y}<br/>',
      pointFormatter: function () {
        const escape = (value: string) =>
          value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const category = escape(this.options.custom?.['category'] || 'Other');
        return `<b>${category}</b><br/>${plot.interval} total: ${formatNumber(this.options.custom?.['amount'])}<br/>Transactions: ${formatNumber(this.options.custom?.['transactionCount'], 0)}`;
      },
    },
    series,
  };
}
