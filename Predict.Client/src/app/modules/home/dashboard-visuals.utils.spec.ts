import { describe, expect, it } from 'vitest';
import Highcharts from 'highcharts';
import { scatterChartOptions } from './dashboard-chart-options';
import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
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
    const options = scatterChartOptions(plot!);
    const symbol = plot!.categories[5].marker.symbol;
    expect(Highcharts.SVGRenderer.prototype.symbols[symbol]).toBeTypeOf(
      'function',
    );
    const series = options.series?.[0] as Highcharts.SeriesScatterOptions;
    const point = series.data?.[5] as Highcharts.PointOptionsObject;
    expect(point.marker?.symbol).toBe(symbol);
  });
});
