import { describe, expect, it } from 'vitest';
import Highcharts from 'highcharts';
import {
  donutChartOptions,
  spendingSplineChartOptions,
} from './dashboard-chart-options';
import {
  TransactionCategory,
  TransactionDomain,
} from '../../modules/transaction/models/transactions.model';
import {
  donutSegments,
  percentileRank,
  spendingScatter,
} from './dashboard-visuals.utils';

const expense = (
  amount: number,
  day: number,
  category = TransactionCategory.OTHER,
) =>
  ({
    amount,
    completionDate: new Date(2026, 0, day),
    registrationDate: null,
    category,
  }) as TransactionDomain;
const range = { start: new Date(2026, 0, 1), end: new Date(2026, 1, 1) };

describe('dashboard visualizations', () => {
  it('labels spending categories with their amounts and shares without tooltips', () => {
    const options = donutChartOptions(
      donutSegments(
        [
          { name: 'Food', amount: 75 },
          { name: 'Travel', amount: 25 },
        ],
        100,
      ),
    );
    expect(options.tooltip).toMatchObject({ enabled: false });
    const series = options.series?.[0] as Highcharts.SeriesPieOptions;
    const labels = series.dataLabels as Highcharts.DataLabelsOptions;
    expect(labels.enabled).toBe(true);
    const formatter = labels.formatter as (this: Highcharts.Point) => string;
    const point = {
      name: 'Food & drink',
      y: 75,
      percentage: 75,
    } as Highcharts.Point;
    const label = formatter.call(point);
    expect(label).toContain('Food &amp; drink');
    expect(label).toContain('75.00');
    expect(label).toContain('75.0%');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const chart = Highcharts.chart(container, options);
    try {
      const rendered = Array.from(
        container.querySelectorAll('.highcharts-data-label'),
        (element) => element.textContent ?? '',
      ).join(' ');
      expect(rendered).toContain('Food');
      expect(rendered).toContain('75.00');
      expect(chart.options.tooltip?.enabled).toBe(false);
    } finally {
      chart.destroy();
      container.remove();
    }
  });

  it('includes the remaining spending in the donut', () => {
    const result = donutSegments([{ name: 'Food', amount: 60 }], 100);
    expect(result.segments.map((item) => item.share)).toEqual([60, 40]);
    expect(result.segments[1].name).toBe('Other categories');
    expect(result.segments[0].color).toMatch(/^#/);
    expect(donutSegments([], 0).segments).toEqual([]);
  });

  it('plots only outgoing non-transfer transactions inside the range', () => {
    const plot = spendingScatter(
      [
        expense(-20, 2),
        expense(-100, 15),
        expense(50, 5),
        expense(-300, 6, TransactionCategory.INTERNAL_TRANSFER),
      ],
      range,
    );
    expect(plot?.count).toBe(2);
    expect(plot?.points.map((point) => point.percentile)).toEqual([0, 100]);
    expect(plot?.points[1].amount).toBe(100);
    expect(plot?.largest[0].amount).toBe(100);
    expect(spendingScatter([], range)).toBeNull();
  });

  it('uses the midpoint for equal amounts and a single transaction', () => {
    expect(percentileRank([10], 10)).toBe(50);
    expect(percentileRank([10, 10, 10], 10)).toBe(50);
    expect(percentileRank([10, 20, 20, 40], 20)).toBe(50);
    const plot = spendingScatter(
      [expense(-10, 1), expense(-20, 2), expense(-20, 3), expense(-40, 4)],
      range,
    );
    expect(plot?.points.map((point) => point.percentile)).toEqual([
      0, 50, 50, 100,
    ]);
  });

  it('sums outgoing transactions per local day and category before ranking', () => {
    const plot = spendingScatter(
      [
        {
          ...expense(-10, 1),
          categoryLabel: 'Food',
          completionDate: new Date(2026, 0, 1, 9),
        },
        {
          ...expense(-20, 1),
          categoryLabel: 'Food',
          completionDate: new Date(2026, 0, 1, 18),
        },
        { ...expense(-5, 1), categoryLabel: 'Travel' },
        { ...expense(-40, 2), categoryLabel: 'Food' },
        { ...expense(100, 1), categoryLabel: 'Food' },
        expense(-100, 1, TransactionCategory.INTERNAL_TRANSFER),
      ],
      range,
    )!;
    expect(plot.count).toBe(4);
    expect(plot.points).toHaveLength(3);
    expect(
      plot.points.find(
        (point) => point.category === 'Food' && point.date.getDate() === 1,
      ),
    ).toMatchObject({ amount: 30, transactionCount: 2, percentile: 50 });
    expect(plot.largest[0]).toMatchObject({
      category: 'Food',
      amount: 40,
      transactionCount: 1,
    });
    const series = spendingSplineChartOptions(plot)
      .series as Highcharts.SeriesSplineOptions[];
    const food = series.find((item) => item.name === 'Food')!;
    expect(food.data).toHaveLength(2);
    expect(
      (food.data?.[0] as Highcharts.PointOptionsObject).custom,
    ).toMatchObject({
      amount: 30,
      transactionCount: 2,
      category: 'Food',
    });
  });

  it('colors each category consistently and reuses the donut palette', () => {
    const plot = spendingScatter(
      [
        { ...expense(-10, 1), categoryLabel: 'Food' },
        { ...expense(-20, 2), categoryLabel: 'Travel' },
        { ...expense(-30, 3), categoryLabel: 'Food' },
        { ...expense(-40, 4), categoryLabel: '' },
      ],
      range,
      [{ name: 'Food', color: '#123456' }],
    );
    expect(plot?.points[0].color).toBe('#123456');
    expect(plot?.points[2].color).toBe('#123456');
    expect(plot?.points[1].color).not.toBe('#123456');
    expect(plot?.categories.map((category) => category.name)).toEqual([
      'Food',
      'Other',
      'Travel',
    ]);
    expect(
      new Set(plot?.categories.map((category) => category.color)).size,
    ).toBe(3);
    expect(plot?.points[0].marker.symbol).toBe(plot?.points[2].marker.symbol);
    expect(
      new Set(plot?.categories.map((category) => category.marker.symbol)).size,
    ).toBe(3);
  });

  it('assigns custom marker shapes after the built-in shapes', () => {
    const plot = spendingScatter(
      Array.from({ length: 8 }, (_, index) => ({
        ...expense(-10, index + 1),
        categoryLabel: `Category ${index}`,
      })),
      range,
    );
    expect(
      new Set(plot?.categories.map((category) => category.marker.symbol)).size,
    ).toBe(8);
    expect(plot?.categories[5].marker.custom).toBe(true);
    expect(plot?.categories[5].marker.path).toMatch(/^M /);
    const options = spendingSplineChartOptions(plot!);
    const symbol = plot!.categories[5].marker.symbol;
    expect(Highcharts.SVGRenderer.prototype.symbols[symbol]).toBeTypeOf(
      'function',
    );
    expect(options.series).toHaveLength(8);
    const series = options.series?.find(
      (item) => item.name === plot!.categories[5].name,
    ) as Highcharts.SeriesSplineOptions;
    expect(series.type).toBe('spline');
    expect(series.marker?.enabled).toBe(true);
    expect(series.marker?.symbol).toBe(symbol);
    expect(series.data).toHaveLength(1);
  });

  it('shows daily amounts without percentile labels in spending tooltips', () => {
    const plot = spendingScatter([expense(-30, 1)], range)!;
    const options = spendingSplineChartOptions(plot);
    expect(options.yAxis).toMatchObject({
      labels: { enabled: false },
      title: { text: null },
    });
    const formatter = (options.tooltip as Highcharts.TooltipOptions)
      .pointFormatter as (this: Highcharts.Point) => string;
    const point = {
      y: 50,
      options: {
        custom: { amount: 30, category: 'Food', transactionCount: 2 },
      },
    } as unknown as Highcharts.Point;
    const text = formatter.call(point);
    expect(text).toContain('Daily total: 30');
    expect(text).toContain('Transactions: 2');
    expect(text).not.toContain('Percentile');
  });

  it('connects each category in chronological order', () => {
    const plot = spendingScatter(
      [
        { ...expense(-10, 3), categoryLabel: 'Food' },
        { ...expense(-20, 2), categoryLabel: 'Travel' },
        { ...expense(-30, 1), categoryLabel: 'Food' },
      ],
      range,
    )!;
    const options = spendingSplineChartOptions({
      ...plot,
      points: [...plot.points].reverse(),
    });
    const series = options.series as Highcharts.SeriesSplineOptions[];
    expect(series.map((item) => item.name)).toEqual(['Food', 'Travel']);
    const food = series[0].data as Highcharts.PointOptionsObject[];
    expect(food.map((point) => point.x)).toEqual([
      new Date(2026, 0, 1).getTime(),
      new Date(2026, 0, 3).getTime(),
    ]);
    expect(food.every((point) => point.custom?.['category'] === 'Food')).toBe(
      true,
    );
    expect(options.legend).toMatchObject({ enabled: false });
  });
});
