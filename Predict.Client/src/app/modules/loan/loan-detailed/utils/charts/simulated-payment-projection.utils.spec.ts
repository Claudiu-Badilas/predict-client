import { describe, expect, it } from 'vitest';
import { SimulatedPaymentProjectionUtils } from './simulated-payment-projection.utils';
import type { HistoricalInstalmentPayment } from '../../models/base-loan-rate.model';

describe('SimulatedPaymentProjectionUtils', () => {
  it('projects planned payments with recalculated amounts and the final payoff date', () => {
    const history = [
      { principalAmount: 80, interestAmount: 20, remainingBalance: 120 },
      { principalAmount: 70, interestAmount: 10, remainingBalance: 50 },
      { principalAmount: 50, interestAmount: 5, remainingBalance: 5 },
    ].map((payment, index) => ({
      ...payment,
      index: index + 1,
      paymentDate: new Date(2025, index, 15),
      insuranceCost: 0,
      instalmentPayment: false,
      earlyPayment: false,
    })) as HistoricalInstalmentPayment[];

    const projection =
      SimulatedPaymentProjectionUtils.getRemainingPaymentDetails(history, [
        { monthlyAmount: 160, payments: 1 },
        { monthlyAmount: 100, payments: 1 },
      ]);

    expect(projection.map((payment) => payment.type)).toEqual([
      'planned-installment',
      'planned-extra',
      'planned-installment',
    ]);
    expect(projection.map((payment) => payment.principalAmount)).toEqual([
      80, 70, 50,
    ]);
    expect(projection[2]).toMatchObject({
      paymentDate: new Date(2025, 1, 15),
      amount: 54.55,
      interestAmount: 4.55,
      insuranceAmount: 0,
    });
  });

  it('returns no future projection when every payment is already paid', () => {
    const paidHistory = [
      {
        index: 1,
        paymentDate: new Date(2024, 0, 15),
        principalAmount: 100,
        interestAmount: 10,
        insuranceCost: 0,
        remainingBalance: 0,
        instalmentPayment: true,
        earlyPayment: false,
      },
    ] as HistoricalInstalmentPayment[];

    expect(
      SimulatedPaymentProjectionUtils.getRemainingPayments(paidHistory, []),
    ).toEqual([]);
  });

  it('projects a scheduled payment from the first unpaid entry', () => {
    const paymentDate = new Date(2024, 1, 15);
    const unpaidHistory = [
      {
        index: 2,
        paymentDate,
        principalAmount: 100,
        interestAmount: 10,
        insuranceCost: 0,
        totalInstalment: 110,
        remainingBalance: 0,
        instalmentPayment: false,
        earlyPayment: false,
      },
    ] as HistoricalInstalmentPayment[];

    expect(
      SimulatedPaymentProjectionUtils.getRemainingPayments(unpaidHistory, [
        { monthlyAmount: 200, payments: 1 },
      ]),
    ).toEqual([
      {
        paymentDate,
        normalPaymentAmount: 110,
        extraPaymentAmount: 0,
      },
    ]);
  });
});
