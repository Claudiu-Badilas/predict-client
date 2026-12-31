import Highcharts from 'highcharts';
import type { ChartBucket, ChartMode } from './dashboard-range.utils';
import type { donutSegments, spendingScatter } from './dashboard-visuals.utils';
import { NumberFormatPipe } from '../../shared/pipes/number-format.pipe';
import { SCATTER_MARKERS } from './scatter-markers';

type Donut = ReturnType<typeof donutSegments>;
type Scatter = NonNullable<ReturnType<typeof spendingScatter>>;

const firstColor = '#238a83';
const secondColor = '#d58c40';
const formatNumber = (
  value: number | string | null | undefined,
  digits = 2,
): string => NumberFormatPipe.numberFormat(value, '—', digits);
const seriesPointFormatter = function (this: Highcharts.Point): string {
  return `<span style="color:${this.color}">●</span> ${this.series.name}: <b>${formatNumber(this.y)}</b><br/>`;
};
const axisNumberFormatter: Highcharts.AxisLabelsFormatterCallbackFunction =
  function () {
    return formatNumber(this.value, 0);
  };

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
  return {
    ...baseOptions(300),
    xAxis: {
      categories: buckets.map((bucket) => bucket.label),
      title: { text: null },
    },
    tooltip: {
      shared: true,
      pointFormatter: seriesPointFormatter,
    },
    series: [
      {
        type,
        name: names[0],
        color: firstColor,
        data: buckets.map((bucket) => bucket.first),
      },
      {
        type,
        name: names[1],
        color: secondColor,
        data: buckets.map((bucket) => bucket.second),
      },
    ] as Highcharts.SeriesOptionsType[],
  };
}

export function donutChartOptions(donut: Donut): Highcharts.Options {
  return {
    ...baseOptions(230),
    chart: { height: 230, spacing: [4, 4, 4, 4], animation: false },
    responsive: {
      rules: [
        {
          condition: { maxWidth: 480 },
          chartOptions: { chart: { height: 190 } },
        },
      ],
    },
    xAxis: undefined,
    yAxis: undefined,
    tooltip: {
      pointFormatter: function () {
        return `<b>${formatNumber(this.y)}</b> · ${formatNumber(this.percentage, 1)}%`;
      },
    },
    series: [
      {
        type: 'pie',
        name: 'Spending',
        innerSize: '65%',
        borderWidth: 0,
        dataLabels: { enabled: false },
        data: donut.segments.map((item) => ({
          name: item.name,
          y: item.amount,
          color: item.color,
        })),
      },
    ],
  };
}

export function scatterChartOptions(plot: Scatter): Highcharts.Options {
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
  return {
    ...baseOptions(290),
    xAxis: {
      type: 'datetime',
      min: first === last ? first - 43200000 : first,
      max: first === last ? last + 43200000 : last,
      tickAmount: 5,
      title: { text: null },
      labels: {
        format:
          last - first > 180 * 86400000 ? '{value:%b %y}' : '{value:%d %b}',
      },
    },
    yAxis: {
      min: 0,
      max: 100,
      tickPositions: [0, 25, 50, 75, 100],
      title: { text: 'Percentile' },
      labels: {
        formatter: function () {
          return `P${formatNumber(this.value, 0)}`;
        },
      },
    },
    tooltip: {
      headerFormat: '{point.x:%d %b %Y}<br/>',
      pointFormatter: function () {
        const escape = (value: string) =>
          value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const name = escape(this.name || 'Transaction');
        const category = escape(this.options.custom?.['category'] || 'Other');
        return `<b>${name}</b><br/>Category: ${category}<br/>Amount: ${formatNumber(this.options.custom?.['amount'])}<br/>Percentile: ${formatNumber(this.y, 1)}`;
      },
    },
    series: [
      {
        type: 'scatter',
        name: 'Spending',
        color: '#388ac2',
        marker: { radius: 5 },
        data: plot.points.map((point) => ({
          x: point.date.getTime(),
          y: point.percentile,
          name: point.name,
          color: point.color,
          marker: { symbol: point.marker.symbol },
          custom: { amount: point.amount, category: point.category },
        })),
      },
    ],
  };
}
