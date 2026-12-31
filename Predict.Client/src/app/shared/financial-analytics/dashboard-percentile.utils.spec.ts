import { describe, expect, it } from 'vitest';
import Highcharts from 'highcharts';
import { trendPercentiles } from './dashboard-percentile.utils';
import { trendChartOptions } from './dashboard-chart-options';
import { ChartBucket } from './dashboard-range.utils';

describe('trend percentiles', () => {
  it('ranks both series together and keeps zero totals at P0', () => {
    expect(
      trendPercentiles([
        { first: 0, second: 20 },
        { first: 10, second: 40 },
      ]),
    ).toEqual([
      { first: 0, second: expect.closeTo(66.67, 2) },
      { first: expect.closeTo(33.33, 2), second: 100 },
    ]);
    expect(trendPercentiles([{ first: 0, second: 0 }])).toEqual([
      { first: 0, second: 0 },
    ]);
    expect(trendPercentiles([{ first: 10, second: 10 }])).toEqual([
      { first: 75, second: 75 },
    ]);
  });

  it('preserves actual amounts in cash-flow points and leaves receipts in amounts', () => {
    const buckets: ChartBucket[] = [
      {
        label: 'Jan',
        first: 10,
        second: 20,
        firstHeight: 50,
        secondHeight: 100,
      },
    ];
    const cashFlow = trendChartOptions(buckets, 'cash-flow', 'bars');
    expect(cashFlow.yAxis).toMatchObject({
      min: 0,
      max: 100,
      labels: { enabled: false },
      title: { text: null },
    });
    const series = cashFlow.series?.[0] as Highcharts.SeriesColumnOptions;
    expect(series.data?.[0]).toMatchObject({ y: 50, custom: { amount: 10 } });
    const tooltip = cashFlow.tooltip as Highcharts.TooltipOptions;
    const formatter = tooltip.pointFormatter as (
      this: Highcharts.Point,
    ) => string;
    const point = {
      color: '#238a83',
      series: { name: 'Income' },
      options: { custom: { amount: 10 } },
      y: 50,
    } as unknown as Highcharts.Point;
    const text = formatter.call(point);
    expect(text).toContain('<b>10.00</b>');
    expect(text).not.toContain('P50');
    const receipts = trendChartOptions(buckets, 'receipts', 'lines');
    expect((receipts.series?.[0] as Highcharts.SeriesLineOptions).data).toEqual(
      [10],
    );
  });

  it('switches the live chart back to amount ticks for receipts', () => {
    const buckets: ChartBucket[] = [
      {
        label: 'Jan',
        first: 1500,
        second: 250,
        firstHeight: 100,
        secondHeight: 16.7,
      },
    ];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const chart = Highcharts.chart(
      container,
      trendChartOptions(buckets, 'cash-flow', 'bars'),
    );
    try {
      chart.update(trendChartOptions(buckets, 'receipts', 'lines'), true, true);
      expect(chart.yAxis[0].options.title?.text).toBeNull();
      expect(chart.yAxis[0].options.labels?.enabled).toBe(true);
      expect(chart.yAxis[0].options.tickPositions).toEqual([
        0, 500, 1000, 1500, 2000,
      ]);
      expect(chart.series[0].points[0].y).toBe(1500);
      expect(chart.series[0].name).toBe('Receipt total');
      chart.update(trendChartOptions(buckets, 'cash-flow', 'bars'), true, true);
      expect(chart.yAxis[0].options.title?.text).toBeNull();
      expect(chart.yAxis[0].options.labels?.enabled).toBe(false);
    } finally {
      chart.destroy();
      container.remove();
    }
  });
});
