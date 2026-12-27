import { describe, expect, it } from 'vitest';
import { InterestProgressChartBarUtils } from './interest-progress.bar-chart.util';
import type { HistoricalInstalmentPayment } from '../../models/base-loan-rate.model';
import type { LoanSimulatorInstalment } from '../../../loan-simulator/models/loan-simulator.model';

describe('InterestProgressChartBarUtils', () => {
  it('returns null when there are no historical payments', () => {
    expect(InterestProgressChartBarUtils.getChart([], [])).toBeNull();
  });

  it('builds a bar chart from paid principal and interest', () => {
    const chart = InterestProgressChartBarUtils.getChart(
      [
        {
          principalAmount: 100,
          interestAmount: 10,
          insuranceCost: 2,
          instalmentPayment: true,
          earlyPayment: false,
        } as HistoricalInstalmentPayment,
      ],
      [],
    );

    expect(chart?.chart?.type).toBe('bar');
    expect(chart?.series).toHaveLength(1);
    expect(chart?.xAxis).toMatchObject({ type: 'category' });
  });

  it('uses lighter category colors for simulated and comparison bars', () => {
    const rates = [
      {
        principalAmount: 100,
        interestAmount: 10,
        insuranceCost: 2,
        instalmentPayment: true,
        earlyPayment: false,
      } as HistoricalInstalmentPayment,
    ];
    const simulation = [
      {
        principalAmount: 20,
        interestAmount: 2,
        instalmentPayment: true,
      } as LoanSimulatorInstalment,
    ];
    const simulated = InterestProgressChartBarUtils.getChart(
      rates,
      [],
      simulation,
    );
    const compared = InterestProgressChartBarUtils.getChart(rates, rates);
    const colorsOf = (series: unknown) =>
      (series as { data: { color: unknown }[] }).data.map(
        (point) => point.color,
      );
    const paidColors = colorsOf(simulated?.series?.[1]);
    const simulatedColors = colorsOf(simulated?.series?.[0]);
    const comparedColors = colorsOf(compared?.series?.[1]);

    expect(simulatedColors).toHaveLength(paidColors.length);
    expect(simulatedColors).toEqual(comparedColors);
    simulatedColors.forEach((value, index) =>
      expect(value).not.toBe(paidColors[index]),
    );
  });
});
