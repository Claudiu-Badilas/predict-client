import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { TransactionViewToggleComponent } from './transaction-view-toggle.component';

@Component({
  imports: [TransactionViewToggleComponent],
  template: '<p-transaction-view-toggle activeView="overview" />',
})
class OverviewPage {}

@Component({
  imports: [TransactionViewToggleComponent],
  template: '<p-transaction-view-toggle activeView="detailed" />',
})
class DetailsPage {}

describe('TransactionViewToggleComponent', () => {
  it('navigates between views and marks the active route', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'transactions', component: OverviewPage },
          { path: 'transactions/detailed', component: DetailsPage },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/transactions');
    const router = TestBed.inject(Router);
    const current = () =>
      harness.routeNativeElement
        ?.querySelector('[aria-current="page"]')
        ?.getAttribute('aria-label');
    const navigate = async (label: string) => {
      const completed = firstValueFrom(
        router.events.pipe(filter((event) => event instanceof NavigationEnd)),
      );
      const links = Array.from(
        harness.routeNativeElement?.querySelectorAll('a') ?? [],
      );
      const link = links.find(
        (item) => item.getAttribute('aria-label') === label,
      );
      expect(link).toBeTruthy();
      link!.click();
      await completed;
      harness.detectChanges();
    };

    expect(
      harness.routeNativeElement?.querySelectorAll('a svg[aria-hidden="true"]')
        .length,
    ).toBe(2);
    expect(
      harness.routeNativeElement?.querySelector(
        'a[aria-label="Transaction overview"]',
      ),
    ).toBeTruthy();
    expect(
      harness.routeNativeElement?.querySelector(
        'a[aria-label="Transaction details"]',
      ),
    ).toBeTruthy();
    expect(current()).toBe('Transaction overview');
    await navigate('Transaction details');
    expect(router.url).toBe('/transactions/detailed');
    expect(current()).toBe('Transaction details');
    await navigate('Transaction overview');
    expect(router.url).toBe('/transactions');
    expect(current()).toBe('Transaction overview');
  });
});
