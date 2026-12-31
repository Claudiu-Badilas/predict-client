import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import {
  TransactionCategory,
  TransactionDomain,
} from '../../models/transactions.model';
import { expectComponentCreation } from 'src/app/testing/component-test-setup';
import { MostCommonTransactionComponent } from './most-common-transaction.component';

describe('MostCommonTransactionComponent', () => {
  const transaction = (
    id: number,
    date: string | null,
    amount: number | null,
    overrides: Partial<TransactionDomain> = {},
  ) =>
    new TransactionDomain({
      id,
      registrationDate: date,
      completionDate: null,
      amount,
      fee: null,
      currency: 'RON',
      description: null,
      transactionType: null,
      provider: null,
      referenceId: null,
      identifier: `${id}`,
      account: 'main',
      category: TransactionCategory.OTHER,
      categoryLabel: 'Other',
      serviceProvider: null,
      merchantName: null,
      ...overrides,
    });

  it('opens details for the selected group, date range and account', () => {
    expectComponentCreation(MostCommonTransactionComponent, (fixture) => {
      fixture.componentRef.setInput('transactions', [
        transaction(1, '2025-03-15', -20),
      ]);
      fixture.componentRef.setInput('rangeStart', new Date(2025, 2, 10));
      fixture.componentRef.setInput('rangeEnd', new Date(2025, 2, 20));
      fixture.detectChanges();
      const button = fixture.nativeElement.querySelector(
        '.period-details-button',
      ) as HTMLButtonElement;
      expect(button).toBeTruthy();
      button.click();
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(
        ['/transactions/detailed'],
        {
          queryParams: {
            from: '2025-03-10',
            to: '2025-03-20',
            account: 'main',
          },
        },
      );
      expect(fixture.componentInstance.currentPeriods()[0].isExpanded).toBe(
        false,
      );
      fixture.componentRef.setInput('economiiTransactions', [
        transaction(2, '2025-03-15', 50, { account: 'economii' }),
      ]);
      fixture.componentRef.setInput('viewMode', 'yearly');
      fixture.componentInstance.setDataset('Economii');
      fixture.detectChanges();
      (
        fixture.nativeElement.querySelector(
          '.period-details-button',
        ) as HTMLButtonElement
      ).click();
      expect(TestBed.inject(Router).navigate).toHaveBeenLastCalledWith(
        ['/transactions/detailed'],
        {
          queryParams: {
            from: '2025-03-10',
            to: '2025-03-20',
            account: 'economii',
          },
        },
      );
    });
  });

  it('creates', () => {
    expectComponentCreation(MostCommonTransactionComponent);
  });

  it('sorts categories by frequency or name within the current view', () => {
    expectComponentCreation(MostCommonTransactionComponent, (fixture) => {
      const food = {
        category: TransactionCategory.SUPERMARKET,
        categoryLabel: 'Food',
      };
      const income = {
        category: TransactionCategory.SALARY,
        categoryLabel: 'Income',
      };
      const cafe = {
        category: TransactionCategory.CAFE_BAKERY,
        categoryLabel: 'Cafe',
      };
      fixture.componentRef.setInput('transactions', [
        transaction(1, '2025-03-01', -10, food),
        transaction(2, '2025-03-03', 100, income),
        transaction(3, '2025-03-02', -20, food),
        transaction(4, '2025-03-04', -5, cafe),
        transaction(5, '2025-02-01', -8, cafe),
        transaction(6, '2025-02-02', -9, cafe),
      ]);
      fixture.componentRef.setInput('viewMode', 'all');
      fixture.detectChanges();
      const component = fixture.componentInstance;

      component.setSortOption('Most per category');
      expect(component.selectedSortOption()).toBe('Most per category');
      expect(component.allTransactions().map((tx) => tx.id)).toEqual([
        4, 6, 5, 3, 1, 2,
      ]);

      component.setSortOption('Fewest per category');
      expect(component.allTransactions().map((tx) => tx.id)).toEqual([
        2, 3, 1, 4, 6, 5,
      ]);

      component.setSortOption('Category A–Z');
      expect(component.allTransactions().map((tx) => tx.id)).toEqual([
        4, 6, 5, 3, 1, 2,
      ]);
      component.setSortOption('Category Z–A');
      expect(component.allTransactions().map((tx) => tx.id)).toEqual([
        2, 3, 1, 4, 6, 5,
      ]);

      component.setSortOption('Most per category');
      fixture.componentRef.setInput('viewMode', 'monthly');
      fixture.detectChanges();
      expect(
        component.currentPeriods()[0].transactions.map((tx) => tx.id),
      ).toEqual([3, 1, 4, 2]);

      component.selectCategory(TransactionCategory.SUPERMARKET);
      expect(
        component.currentPeriods()[0].transactions.map((tx) => tx.id),
      ).toEqual([3, 1]);
      component.setSortMode('invalid');
      expect(component.selectedSortOption()).toBe('Most per category');
    });
  });

  it('shows ignored internal transfers only on Main and excludes them from totals', () => {
    expectComponentCreation(MostCommonTransactionComponent, (fixture) => {
      fixture.componentRef.setInput('transactions', [
        transaction(1, '2025-03-01', -20, {
          category: TransactionCategory.INTERNAL_TRANSFER,
        }),
        transaction(2, '2025-03-02', -30, {
          account: 'Other',
          category: TransactionCategory.INTERNAL_TRANSFER,
        }),
      ]);
      fixture.componentRef.setInput('economiiTransactions', [
        transaction(3, '2025-03-03', 20, {
          account: '',
          category: TransactionCategory.INTERNAL_TRANSFER,
        }),
      ]);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([1]);
      expect(component.totalIncome()).toBe(0);
      expect(component.totalExpense()).toBe(0);
      expect(component.totalTransactions()).toBe(0);
      expect(component.currentPeriods()[0]).toMatchObject({
        totalIncome: 0,
        totalExpense: 0,
        transactionCount: 0,
      });
      fixture.componentRef.setInput('viewMode', 'all');
      fixture.detectChanges();
      expect(
        fixture.nativeElement
          .querySelector(
            '.transaction-row--ignored .transaction-side .ignored-icon',
          )
          ?.getAttribute('aria-label'),
      ).toBe('Ignored, excluded from totals');
      component.selectedAccount.set('other');
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([2]);
      expect(component.totalExpense()).toBe(30);
      expect(component.ignoreInternalTransfers()).toBe(false);
      component.selectedAccount.set('economii');
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([3]);
      expect(component.economiiTotal()).toBe(20);
    });
  });

  it('filters, searches, sorts, groups, and emits transaction view changes', () => {
    expectComponentCreation(MostCommonTransactionComponent, (fixture) => {
      vi.stubGlobal(
        'requestAnimationFrame',
        (callback: FrameRequestCallback) => {
          callback(0);
          return 1;
        },
      );
      const component = fixture.componentInstance;
      const scrollContainer = fixture.nativeElement.querySelector(
        '.transactions-scroll',
      ) as HTMLElement;
      const page = document.createElement('main');
      page.scrollTo = vi.fn();
      vi.spyOn(scrollContainer, 'closest').mockReturnValue(page);
      const mainTransactions = [
        transaction(1, '2025-03-20', -50, {
          category: TransactionCategory.SUPERMARKET,
          categoryLabel: 'Food',
          serviceProvider: ' Lidl ',
          description: 'Weekly groceries',
        }),
        transaction(2, '2025-03-01', 100, {
          category: TransactionCategory.SALARY,
          categoryLabel: 'Income',
          merchantName: 'Employer',
        }),
        transaction(3, '2025-02-28', -20, {
          category: TransactionCategory.INTERNAL_TRANSFER,
        }),
        transaction(4, null, null, { provider: 'No date' }),
        transaction(5, '2024-12-31', -10, {
          category: TransactionCategory.CAFE_BAKERY,
          categoryLabel: 'Cafe',
          provider: 'Coffee house',
        }),
        transaction(7, '2024-12-30', 10, {
          category: TransactionCategory.OTHER,
          categoryLabel: 'Refund',
          provider: 'Merchant',
        }),
        transaction(10, '2025-03-15', null, {
          category: TransactionCategory.OTHER,
          categoryLabel: 'Unknown',
        }),
      ];
      const savings = transaction(6, '2025-03-05', 5, {
        account: '',
        categoryLabel: 'Savings',
      });
      const emptySavings = transaction(9, '2025-03-06', null, {
        account: '',
        categoryLabel: 'Savings',
      });
      fixture.componentRef.setInput('transactions', mainTransactions);
      fixture.componentRef.setInput('economiiTransactions', [
        savings,
        emptySavings,
      ]);
      fixture.detectChanges();

      expect(component.accountOptions().map((option) => option.label)).toEqual([
        'Main',
        'Economii',
      ]);
      expect(component.activeAccount()?.key).toBe('main');
      expect(component.selectedTransaction()).toHaveLength(7);
      expect(component.filteredTransactions()).toHaveLength(7);
      expect(component.totalIncome()).toBe(110);
      expect(component.totalExpense()).toBe(60);
      expect(component.totalTransactions()).toBe(6);
      expect(component.allTransactions()[0].id).toBe(1);
      expect(component.currentPeriods().map((period) => period.title)).toEqual([
        'Mar 2025',
        'Feb 2025',
        'Dec 2024',
      ]);
      expect(component.currentPeriods()[0]).toMatchObject({
        totalIncome: 100,
        totalExpense: 50,
        difference: 50,
        transactionCount: 3,
      });
      const march = component.currentPeriods()[0];
      component.togglePeriod(march);
      expect(component.currentPeriods()[0].isExpanded).toBe(true);
      component.togglePeriod(component.currentPeriods()[1]);
      expect(component.currentPeriods()[0].isExpanded).toBe(false);
      component.togglePeriod(component.currentPeriods()[1]);
      expect(component.currentPeriods()[1].isExpanded).toBe(false);
      expect(component.formatDay(null)).toBe('');
      expect(component.formatDay(new Date(2025, 2, 20))).toContain('20');

      component.selectCategory(TransactionCategory.SUPERMARKET);
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([1]);
      expect(component.selectedCategoryLabel()).toBe('Food');
      component.selectCategory(TransactionCategory.SUPERMARKET);
      expect(component.selectedCategory()).toBeNull();
      component.selectProvider('lidl');
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([1]);
      component.selectProvider('LIDL');
      expect(component.selectedProvider()).toBeNull();
      component.selectProvider('coffee house');
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([5]);
      component.selectProvider('employer');
      expect(component.filteredTransactions().map((tx) => tx.id)).toEqual([2]);
      component.clearTransactionFilter();
      expect(component.filteredTransactions()).toHaveLength(7);

      component.onSearchInput({
        target: { value: 'GROCERIES' },
      } as unknown as Event);
      expect(component.searchTerm()).toBe('GROCERIES');
      expect(component.selectedTransaction().map((tx) => tx.id)).toEqual([1]);
      component.onSearchInput({
        target: { value: 'not found' },
      } as unknown as Event);
      expect(component.selectedTransaction()).toEqual([]);
      component.clearSearch();
      expect(component.searchTerm()).toBe('');

      component.toggleDateSort();
      expect(component.sortMode()).toBe('oldest');
      component.toggleDateSort();
      expect(component.sortMode()).toBe('recent');
      component.toggleAmountSort();
      expect(component.sortMode()).toBe('amount-desc');
      component.toggleAmountSort();
      expect(component.sortMode()).toBe('amount-asc');
      expect(component.allTransactions()[0].amount).toBeNull();

      const viewModes: string[] = [];
      component.viewModeChange.subscribe((value) => viewModes.push(value));
      component.setViewMode('yearly');
      component.setViewModeFromToggle('all');
      component.setViewModeFromToggle('monthly');
      component.setViewModeFromToggle('yearly');
      component.setViewModeFromToggle('invalid');
      expect(viewModes).toEqual(['yearly', 'all', 'monthly', 'yearly']);
      fixture.componentRef.setInput('viewMode', 'yearly');
      fixture.detectChanges();
      expect(component.currentPeriods().map((period) => period.title)).toEqual([
        '2025',
        '2024',
      ]);
      fixture.componentRef.setInput('viewMode', 'all');
      fixture.detectChanges();
      expect(component.currentPeriods()).toEqual([]);
      fixture.componentRef.setInput('viewMode', 'yearly');
      fixture.detectChanges();

      const ranges: unknown[] = [];
      component.dateRangeChange.subscribe((range) => ranges.push(range));
      const range = {
        fromDate: new Date(2025, 0, 1),
        toDate: new Date(2025, 1, 1),
      };
      component.onDateRangeChange(range as never);
      expect(ranges).toEqual([range]);

      const datasets: string[] = [];
      component.datasetChanged.subscribe((value) => datasets.push(value));
      component.searchTerm.set('keep?');
      component.selectedProvider.set('Lidl');
      component.setDataset('missing');
      expect(datasets).toEqual([]);
      component.setDataset('Economii');
      expect(datasets).toEqual(['economii']);
      expect(component.showEconomii()).toBe(true);
      expect(component.selectedTransaction().map((tx) => tx.id)).toEqual([
        6, 9,
      ]);
      expect(component.economiiTotal()).toBe(5);
      expect(component.searchTerm()).toBe('');
      expect(component.selectedProvider()).toBeNull();

      component.selectedAccount.set('unknown');
      expect(component.activeAccount()?.key).toBe('main');
      expect(component.filteredTransactions().map((tx) => tx.id)).toContain(3);
      fixture.componentRef.setInput('viewMode', 'monthly');
      fixture.detectChanges();
      expect(component.currentPeriods().map((period) => period.title)).toEqual([
        'Mar 2025',
        'Feb 2025',
        'Dec 2024',
      ]);

      fixture.componentRef.setInput('transactions', [
        transaction(7, '2025-01-01', 1, { account: 'zeta' }),
        transaction(8, '2025-01-02', 2, { account: 'alpha' }),
      ]);
      fixture.componentRef.setInput('economiiTransactions', []);
      fixture.detectChanges();
      expect(component.accountOptions().map((option) => option.label)).toEqual([
        'alpha',
        'zeta',
      ]);
      expect(component.activeAccount()?.key).toBe('alpha');
      component.selectedAccount.set('missing');
      expect(component.activeAccount()?.key).toBe('alpha');
      fixture.componentRef.setInput('transactions', []);
      fixture.detectChanges();
      expect(component.activeAccount()).toBeNull();
      fixture.componentRef.setInput('viewMode', 'monthly');
      fixture.detectChanges();
      expect(component.currentPeriods()).toEqual([]);
      expect(page.scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: 'smooth',
      });
    });
  });
});
