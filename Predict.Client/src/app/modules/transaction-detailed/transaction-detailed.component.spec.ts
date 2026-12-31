import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { expectComponentCreation } from '../../testing/component-test-setup';
import {
  TransactionCategory,
  TransactionDomain,
} from '../transaction/models/transactions.model';
import { TransactionService } from '../transaction/services/transaction.service';
import { TransactionDetailedComponent } from './transaction-detailed.component';
import { transactionDetailedRoutes } from './transaction-detailed.routing';
import { transactionRoutes } from '../transaction/transaction.routing';

describe('TransactionDetailedComponent', () => {
  beforeEach(() => {
    TestBed.overrideComponent(HighchartWrapperComponent, {
      set: { template: '' },
    });
  });
  const transaction = (
    amount: number,
    currency: string,
    account: string,
    merchant: string,
  ) =>
    ({
      amount,
      currency,
      account,
      merchantName: merchant,
      category: 'other',
      categoryLabel: 'Other',
      completionDate: new Date(),
      registrationDate: null,
    }) as TransactionDomain;

  it('shows account summaries without currency or activity controls', () => {
    const first = transaction(-20, 'RON', 'main', 'Market');
    const second = transaction(50, 'EUR', 'economii', 'Salary');
    const service = {
      getTransactions: vi.fn(() =>
        of({ transactions: [first], economii: [second] }),
      ),
    };
    expectComponentCreation(
      TransactionDetailedComponent,
      (fixture) => {
        TestBed.tick();
        fixture.detectChanges();
        const cards = fixture.nativeElement.querySelectorAll('.summary-card');
        expect(cards.length).toBe(2);
        expect(
          Array.from(
            fixture.nativeElement.querySelectorAll(
              '.summary-card dt',
            ) as NodeListOf<HTMLElement>,
            (label) => label.textContent?.trim(),
          ),
        ).toEqual(['Income', 'Spending', 'Net', 'Transactions']);
        const dropdowns = fixture.nativeElement.querySelectorAll(
          '.toolbar p-dropdown-select',
        );
        expect(dropdowns.length).toBe(2);
        expect(dropdowns[0].classList.contains('account-select')).toBe(true);
        expect(dropdowns[1].classList.contains('period-select')).toBe(true);
        const component = fixture.componentInstance;
        expect(component.load().status).toBe('ready');
        expect(component.accounts()).toEqual(['main', 'economii']);
        expect(component.accountOptions()).toEqual(['Main', 'Economii']);
        expect(component.selectedAccountLabel()).toBe('Main');
        expect(component.currency()).toBe('RON');
        expect(component.transactions()).toEqual([first]);
        expect(
          fixture.nativeElement.querySelector(
            '.toolbar select[aria-label="Currency"]',
          ),
        ).toBeNull();
        component.selectAccount('Economii');
        expect(component.currency()).toBe('EUR');
        expect(component.transactions()).toEqual([second]);
        component.selectAccount('All accounts');
        expect(component.selectedAccountLabel()).toBe('Economii');
        component.selectAccount('Main');
        fixture.detectChanges();
        expect(
          fixture.nativeElement.querySelector('.metrics').textContent,
        ).not.toContain('RON');
        expect(component.summary().spending).toBe(20);
        expect(
          fixture.nativeElement.querySelector('.cash-flow h2').textContent,
        ).toContain('Income & spending');
        expect(
          fixture.nativeElement
            .querySelector('.cash-flow-title span')
            .textContent.trim(),
        ).toBe('Monthly');
        expect(
          fixture.nativeElement.querySelector('.cash-flow .chart-legend'),
        ).toBeNull();
        expect(
          fixture.nativeElement.querySelector('.cash-flow .notice'),
        ).toBeNull();
        expect(
          component.cashFlowChart().some((bucket) => bucket.second === 20),
        ).toBe(true);
        const linesButton = fixture.nativeElement.querySelectorAll(
          '.cash-flow p-platform-toggle button',
        )[1] as HTMLButtonElement;
        linesButton.click();
        fixture.detectChanges();
        expect(component.chartDisplay()).toBe('lines');
        expect(linesButton.getAttribute('aria-pressed')).toBe('true');
        const dataSections = Array.from(
          fixture.nativeElement.querySelectorAll('details.chart-data'),
        ) as HTMLDetailsElement[];
        expect(dataSections).toHaveLength(3);
        expect(dataSections.every((section) => !section.open)).toBe(true);
        dataSections[1].querySelector('summary')!.click();
        dataSections[2].querySelector('summary')!.click();
        expect(dataSections[1].open).toBe(true);
        expect(dataSections[2].open).toBe(true);
        expect(fixture.nativeElement.querySelector('.activity')).toBeNull();
      },
      [{ provide: TransactionService, useValue: service }],
    );
  });

  it('ignores Main internal transfers in totals and charts only', () => {
    const mainExpense = transaction(-20, 'RON', 'main', 'Market');
    const mainTransfer = {
      ...transaction(-100, 'RON', 'main', 'Transfer'),
      category: TransactionCategory.INTERNAL_TRANSFER,
    };
    const savingsTransfer = {
      ...transaction(100, 'RON', 'economii', 'Transfer'),
      category: TransactionCategory.INTERNAL_TRANSFER,
    };
    const service = {
      getTransactions: () =>
        of({
          transactions: [mainExpense, mainTransfer],
          economii: [savingsTransfer],
        }),
    };
    expectComponentCreation(
      TransactionDetailedComponent,
      (fixture) => {
        TestBed.tick();
        fixture.detectChanges();
        const component = fixture.componentInstance;
        expect(component.accountTransactions()).toHaveLength(2);
        expect(component.transactions()).toEqual([mainExpense]);
        expect(component.summary().spending).toBe(20);
        expect(
          component
            .cashFlowChart()
            .reduce((sum, bucket) => sum + bucket.second, 0),
        ).toBe(20);
        component.selectAccount('Economii');
        expect(component.transactions()).toEqual([savingsTransfer]);
        expect(component.summary().income).toBe(100);
        expect(
          component
            .cashFlowChart()
            .reduce((sum, bucket) => sum + bucket.first, 0),
        ).toBe(100);
      },
      [{ provide: TransactionService, useValue: service }],
    );
  });

  it('offers calendar years and filters the selected year', () => {
    const year = new Date().getFullYear();
    const older = {
      ...transaction(-20, 'RON', 'main', 'Market'),
      completionDate: new Date(year - 2, 4, 10),
    };
    const recent = transaction(-10, 'RON', 'main', 'Market');
    const service = {
      getTransactions: () =>
        of({ transactions: [older, recent], economii: [] }),
    };
    expectComponentCreation(
      TransactionDetailedComponent,
      (fixture) => {
        const component = fixture.componentInstance;
        expect(component.periodOptions()).toContain(String(year - 2));
        component.selectPeriod(String(year - 2));
        expect(component.selectedPeriodLabel()).toBe(String(year - 2));
        expect(component.range().start).toEqual(new Date(year - 2, 0, 1));
        expect(component.range().end).toEqual(new Date(year - 1, 0, 1));
        expect(component.transactions()).toEqual([older]);
        component.selectPeriod(String(year));
        expect(component.transactions()).toEqual([recent]);
      },
      [{ provide: TransactionService, useValue: service }],
    );
  });

  it('loads the account and inclusive date range from a group link', () => {
    const params = convertToParamMap({
      from: '2025-03-10',
      to: '2025-03-20',
      account: 'economii',
    });
    const queryParamMap = new BehaviorSubject(params);
    const route = { snapshot: { queryParamMap: params }, queryParamMap };
    const service = {
      getTransactions: vi.fn(() => of({ transactions: [], economii: [] })),
    };
    expectComponentCreation(
      TransactionDetailedComponent,
      (fixture) => {
        TestBed.tick();
        const component = fixture.componentInstance;
        expect(component.period()).toBe('custom');
        expect(component.selectedAccount()).toBe('economii');
        expect(component.range().start).toEqual(new Date(2025, 2, 10));
        expect(component.range().end).toEqual(new Date(2025, 2, 21));
        expect(service.getTransactions).toHaveBeenCalledWith(
          new Date(1900, 0, 1),
          expect.any(Date),
        );
        queryParamMap.next(
          convertToParamMap({ from: '2025-02-31', to: '2025-03-20' }),
        );
        expect(component.period()).toBe('three-months');
        expect(component.selectedAccount()).toBe('main');
      },
      [
        { provide: ActivatedRoute, useValue: route },
        { provide: TransactionService, useValue: service },
      ],
    );
  });

  it('shows an error when loading fails', () => {
    const service = {
      getTransactions: () => throwError(() => new Error('Unavailable')),
    };
    expectComponentCreation(
      TransactionDetailedComponent,
      (fixture) => {
        TestBed.tick();
        fixture.detectChanges();
        expect(fixture.componentInstance.load().status).toBe('error');
        expect(
          fixture.nativeElement.querySelector('[role="alert"]'),
        ).toBeTruthy();
      },
      [{ provide: TransactionService, useValue: service }],
    );
  });

  it('registers a lazy details route', () => {
    expect(
      transactionRoutes.find((route) => route.path === 'detailed')
        ?.loadChildren,
    ).toBeDefined();
    expect(transactionDetailedRoutes[0].loadComponent).toBeDefined();
  });
});
