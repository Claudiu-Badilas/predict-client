import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { EMPTY, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { ToastStore } from 'src/app/core/toast-notifications/toast.store';
import { LayoutStore } from 'src/app/store/layout.store';
import { SimulationCombinationsStore } from '../components/simulation-combinations/simulation-combinations.store';
import type { RepaymentSchedule } from '../models/loan.model';
import { LoanService } from '../services/loan.service';
import { LoanStore } from './loan.store';

describe('LoanStore detailed simulation', () => {
  it('uses the detailed selection even when the overview selection differs', () => {
    const instalments = Array.from({ length: 4 }, (_, index) => ({
      instalmentId: index + 1,
      paymentDate: new Date(2025, index, 15),
      principalAmount: 90,
      interestAmount: 10,
      insuranceCost: 0,
      totalInstalment: 100,
      remainingBalance: 270 - index * 90,
    }));
    const schedules = [
      {
        name: 'Base',
        date: new Date(2024, 11, 1),
        isBasePayment: true,
        monthlyInstalments: instalments,
      },
      {
        name: 'After payment',
        date: new Date(2025, 0, 15),
        isNormalPayment: true,
        monthlyInstalments: instalments.slice(1),
      },
    ] as unknown as RepaymentSchedule[];

    TestBed.configureTestingModule({
      providers: [
        LoanStore,
        { provide: Router, useValue: { url: '/', events: EMPTY } },
        { provide: LocalStorageService, useValue: {} },
        { provide: ToastStore, useValue: {} },
        {
          provide: LayoutStore,
          useValue: { beginOperation: vi.fn(), endOperation: vi.fn() },
        },
        {
          provide: LoanService,
          useValue: { getRepaymentSchedules: () => of(schedules) },
        },
        {
          provide: SimulationCombinationsStore,
          useValue: { rows: signal([{ monthlyAmount: 1000, payments: null }]) },
        },
      ],
    });
    const store = TestBed.inject(LoanStore);
    store.loadRepaymentSchedules();
    store.selectDetailedLoan('After payment');

    expect(store.selectedOverviewSchedule()?.name).toBe('Base');
    expect(
      store
        .detailedSimulationMonthlyInstalmentBatches()
        .flatMap((batch) =>
          batch.instalments.map((payment) => payment.instalmentId),
        ),
    ).toEqual([2, 3, 4]);
    expect(
      store
        .simulationMonthlyInstalmentBatches()
        .flatMap((batch) =>
          batch.instalments.map((payment) => payment.instalmentId),
        ),
    ).toEqual([1, 2, 3, 4]);
    expect(
      store.detailedSimulatedPaymentDetails().map((payment) => payment.type),
    ).toEqual(['planned-installment', 'planned-extra', 'planned-extra']);
    expect(
      store
        .detailedSimulatedPaymentDetails()
        .reduce((total, payment) => total + payment.principalAmount, 0),
    ).toBe(270);
  });
});
