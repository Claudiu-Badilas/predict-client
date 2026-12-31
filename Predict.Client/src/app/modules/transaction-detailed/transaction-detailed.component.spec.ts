import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { expectComponentCreation } from '../../testing/component-test-setup';
import { TransactionDomain } from '../transaction/models/transactions.model';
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
        expect(component.accounts()).toEqual(['economii', 'main']);
        expect(component.currency()).toBeNull();
        expect(component.transactions()).toHaveLength(2);
        expect(
          fixture.nativeElement.querySelector(
            '.toolbar select[aria-label="Currency"]',
          ),
        ).toBeNull();
        expect(
          fixture.nativeElement.querySelector('.module-scroll [role="status"]')
            .textContent,
        ).toContain('mixed currencies');
        component.selectAccount('main');
        expect(component.currency()).toBe('RON');
        expect(component.selectedAccountLabel()).toBe('main');
        component.selectAccount('All accounts');
        expect(component.transactions()).toHaveLength(2);
        component.selectAccount('main');
        fixture.detectChanges();
        expect(
          fixture.nativeElement.querySelector('.metrics').textContent,
        ).not.toContain('RON');
        expect(component.summary().spending).toBe(20);
        expect(fixture.nativeElement.querySelector('.activity')).toBeNull();
      },
      [{ provide: TransactionService, useValue: service }],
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
