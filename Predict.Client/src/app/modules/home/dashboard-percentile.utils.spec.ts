import { describe, expect, it } from 'vitest';
import type Highcharts from 'highcharts';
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
    expect(cashFlow.yAxis).toMatchObject({ min: 0, max: 100 });
    const series = cashFlow.series?.[0] as Highcharts.SeriesColumnOptions;
    expect(series.data?.[0]).toMatchObject({ y: 50, custom: { amount: 10 } });
    const receipts = trendChartOptions(buckets, 'receipts', 'lines');
    expect((receipts.series?.[0] as Highcharts.SeriesLineOptions).data).toEqual(
      [10],
    );
  });
});
