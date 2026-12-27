import { describe, expect, it } from 'vitest';
import { LoanMonthlyPaymentsChartUtils } from './loan-monthly-payments.chart.util';
import type { HistoricalInstalmentPayment } from '../../models/base-loan-rate.model';
import { Colors } from 'src/app/shared/styles/colors';

describe('LoanMonthlyPaymentsChartUtils', () => {
  it('returns null without historical or simulated payments', () => {
    expect(LoanMonthlyPaymentsChartUtils.getChart([], false)).toBeNull();
  });

  it('creates monthly categories and stacked payment series', () => {
    const chart = LoanMonthlyPaymentsChartUtils.getChart(
      [
        {
          paymentDate: new Date(2024, 0, 15),
          principalAmount: 90,
          interestAmount: 10,
          insuranceCost: 2,
          instalmentPayment: true,
          earlyPayment: false,
        } as HistoricalInstalmentPayment,
      ],
      false,
    );
    const xAxis = Array.isArray(chart?.xAxis) ? chart.xAxis[0] : chart?.xAxis;

    expect(xAxis?.categories).toHaveLength(1);
    expect(chart?.plotOptions?.series).toMatchObject({
      inactiveOtherPoints: true,
      states: { inactive: { opacity: 0.25 } },
    });
    expect(xAxis?.plotBands).toEqual([
      { from: -0.5, to: 0.5, color: 'rgba(75, 170, 245, 0.14)' },
    ]);
    expect(chart?.series).toHaveLength(7);
  });

  it('only highlights months with paid payments', () => {
    const chart = LoanMonthlyPaymentsChartUtils.getChart(
      [
        {
          paymentDate: new Date(2024, 0, 15),
          principalAmount: 90,
          interestAmount: 10,
          insuranceCost: 2,
          instalmentPayment: false,
          earlyPayment: false,
        } as HistoricalInstalmentPayment,
      ],
      false,
    );
    const xAxis = Array.isArray(chart?.xAxis) ? chart.xAxis[0] : chart?.xAxis;
    expect(xAxis?.plotBands).toEqual([]);
  });

  it('omits zero and null values from the tooltip', () => {
    const chart = LoanMonthlyPaymentsChartUtils.getChart(
      [
        {
          paymentDate: new Date(2024, 0, 15),
          principalAmount: 90,
          interestAmount: 10,
          insuranceCost: 2,
          instalmentPayment: true,
          earlyPayment: false,
        } as HistoricalInstalmentPayment,
      ],
      false,
    );
    const formatter = chart?.tooltip?.formatter as unknown as (
      this: unknown,
    ) => string;
    const result = formatter.call({
      category: 'Jan 2024',
      x: 0,
      series: {
        chart: {
          series: [
            { name: 'Scheduled principal', y: 90 },
            { name: 'Unpaid interest', y: 0 },
            { name: 'Estimated interest', y: null },
          ].map(({ name, y }) => {
            const series = { name, visible: true };
            return { ...series, points: [{ x: 0, y, series }] };
          }),
        },
      },
    });

    expect(result).toContain('Scheduled principal');
    expect(result).not.toContain('Unpaid interest');
    expect(result).not.toContain('Estimated interest');
  });

  it('uses the same component colors for planned and estimated payments', () => {
    const chart = LoanMonthlyPaymentsChartUtils.getChart([], false, [
      {
        paymentDate: new Date(2024, 0, 15),
        type: 'planned-installment',
        amount: 102,
        principalAmount: 90,
        interestAmount: 10,
        insuranceAmount: 2,
      },
      {
        paymentDate: new Date(2024, 1, 15),
        type: 'estimate',
        amount: 102,
        principalAmount: 90,
        interestAmount: 10,
        insuranceAmount: 2,
      },
    ]);
    const series = chart?.series as {
      name: string;
      color: string;
      data: number[];
    }[];
    const findSeries = (name: string) =>
      series.find((item) => item.name === name);
    const xAxis = Array.isArray(chart?.xAxis) ? chart.xAxis[0] : chart?.xAxis;

    expect(xAxis?.plotBands).toEqual([
      { from: -0.5, to: 0.5, color: 'rgba(222, 100, 161, 0.14)' },
    ]);

    expect(findSeries('Simulated principal')).toMatchObject({
      color: Colors.GREEN_300,
      data: [90, 0],
    });
    expect(findSeries('Simulated insurance')).toMatchObject({
      color: Colors.YELLOW_400,
      data: [2, 0],
    });
    expect(findSeries('Simulated interest')).toMatchObject({
      color: Colors.BS_ORANGE,
      data: [10, 0],
    });
    expect(findSeries('Estimated principal')?.color).toBe(Colors.GREEN_300);
    expect(findSeries('Estimated insurance')?.color).toBe(Colors.YELLOW_400);
    expect(findSeries('Estimated interest')?.color).toBe(Colors.BS_ORANGE);
    expect(findSeries('Unpaid principal')?.color).toBe(Colors.GREEN_300);
    expect(findSeries('Unpaid interest')?.color).toBe(Colors.BS_ORANGE);
  });
});
