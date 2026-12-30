import type Highcharts from 'highcharts';
import type { ChartBucket, ChartMode } from './dashboard-range.utils';
import type { donutSegments, spendingScatter } from './dashboard-visuals.utils';

type Donut = ReturnType<typeof donutSegments>;
type Scatter = NonNullable<ReturnType<typeof spendingScatter>>;

const firstColor = '#238a83';
const secondColor = '#d58c40';

function baseOptions(height: number): Highcharts.Options {
  return {
    chart: { height, spacing: [12, 8, 8, 4], animation: false },
    time: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    title: { text: '' },
    legend: { enabled: false },
    plotOptions: { series: { animation: false } },
    xAxis: { title: { text: null } },
    yAxis: { title: { text: null }, min: 0 },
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
  currency: string,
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
      valueDecimals: 2,
      valueSuffix: currency === 'Unspecified' ? '' : ` ${currency}`,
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

export function donutChartOptions(
  donut: Donut,
  currency: string,
): Highcharts.Options {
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
      pointFormat:
        '<b>{point.y:,.2f}' +
        (currency === 'Unspecified' ? '' : ` ${currency}`) +
        '</b> · {point.percentage:.1f}%',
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

export function scatterChartOptions(
  plot: Scatter,
  currency: string,
): Highcharts.Options {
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
    yAxis: { min: 0, max: plot.max, title: { text: null } },
    tooltip: {
      headerFormat: '{point.x:%d %b %Y}<br/>',
      pointFormat:
        '<b>{point.name}</b><br/>{point.y:,.2f}' +
        (currency === 'Unspecified' ? '' : ` ${currency}`),
    },
    series: [
      {
        type: 'scatter',
        name: 'Spending',
        color: '#388ac2',
        marker: { radius: 4, symbol: 'circle' },
        data: plot.points.map((point) => ({
          x: point.date.getTime(),
          y: point.amount,
          name: point.name,
        })),
      },
    ],
  };
}
