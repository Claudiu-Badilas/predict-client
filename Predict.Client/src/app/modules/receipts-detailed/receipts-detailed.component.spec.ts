import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HighchartWrapperComponent } from '../../shared/components/highcharts-wrapper/highcharts-wrapper.component';
import { expectComponentCreation } from '../../testing/component-test-setup';
import { ReceiptDomain } from '../receipts/models/receipts-domain.model';
import { ReceiptsService } from '../receipts/services/receipts.service';
import { receiptsRoutes } from '../receipts/receipts.routing';
import { ReceiptsDetailedComponent } from './receipts-detailed.component';
import { receiptsDetailedRoutes } from './receipts-detailed.routing';

describe('ReceiptsDetailedComponent', () => {
  const emptyParams = convertToParamMap({});
  const defaultRoute = {
    snapshot: { queryParamMap: emptyParams },
    queryParamMap: of(emptyParams),
  };
  beforeEach(() => {
    TestBed.overrideComponent(HighchartWrapperComponent, {
      set: { template: '' },
    });
  });

  const receipt = (
    date: Date,
    currency: string,
    totalPrice: number,
    provider: string,
  ) =>
    ({
      id: totalPrice,
      date,
      currency,
      totalPrice,
      totalDiscount: 2,
      provider,
      products: [{ name: 'Milk', price: 5, quantity: 2 }],
    }) as ReceiptDomain;

  it('filters by currency and calendar year and renders the charts', () => {
    const year = new Date().getFullYear();
    const data = [
      receipt(new Date(year - 2, 4, 10), 'RON', 30, 'Market'),
      receipt(new Date(year - 2, 5, 10), 'EUR', 20, 'Shop'),
      receipt(new Date(), 'RON', 50, 'Market'),
    ];
    const service = { getReceipts: vi.fn(() => of(data)) };
    expectComponentCreation(
      ReceiptsDetailedComponent,
      (fixture) => {
        const component = fixture.componentInstance;
        expect(component.periodOptions()).toContain(String(year - 2));
        component.selectPeriod(String(year - 2));
        expect(component.currencies()).toEqual(['EUR', 'RON']);
        component.selectCurrency('RON');
        fixture.detectChanges();
        expect(component.summary().receiptTotal).toBe(30);
        expect(component.summary().discounts).toBe(2);
        expect(component.stores()).toEqual([
          { name: 'Market', amount: 30, count: 1 },
        ]);
        expect(component.products()).toEqual([
          { name: 'Milk', amount: 10, count: 1 },
        ]);
        expect(
          component.chart().reduce((sum, item) => sum + item.first, 0),
        ).toBe(30);
        expect(
          fixture.nativeElement.querySelectorAll('p-highcharts-wrapper'),
        ).toHaveLength(3);
        expect(
          fixture.nativeElement.querySelectorAll('details.chart-data'),
        ).toHaveLength(3);
        component.selectChartDisplay('lines');
        expect(component.chartDisplay()).toBe('lines');
      },
      [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: defaultRoute },
        { provide: ReceiptsService, useValue: service },
      ],
    );
  });

  it('restores a custom dashboard range and handles invalid navigation', () => {
    const params = convertToParamMap({
      period: 'custom',
      from: '2025-03-10',
      to: '2025-03-20',
      currency: 'RON',
    });
    const queryParamMap = new BehaviorSubject(params);
    const route = { snapshot: { queryParamMap: params }, queryParamMap };
    const service = {
      getReceipts: () =>
        of([receipt(new Date(2025, 2, 15), 'RON', 30, 'Market')]),
    };
    expectComponentCreation(
      ReceiptsDetailedComponent,
      (fixture) => {
        const component = fixture.componentInstance;
        expect(component.period()).toBe('custom');
        expect(component.range().start).toEqual(new Date(2025, 2, 10));
        expect(component.range().end).toEqual(new Date(2025, 2, 21));
        expect(component.summary().receiptTotal).toBe(30);
        queryParamMap.next(
          convertToParamMap({ period: 'custom', from: '2025-02-31' }),
        );
        expect(component.period()).toBe('three-months');
      },
      [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: ReceiptsService, useValue: service },
      ],
    );
  });

  it('shows an error when receipts cannot be loaded', () => {
    expectComponentCreation(
      ReceiptsDetailedComponent,
      (fixture) => {
        expect(
          fixture.nativeElement.querySelector('[role="alert"]'),
        ).toBeTruthy();
      },
      [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: defaultRoute },
        {
          provide: ReceiptsService,
          useValue: {
            getReceipts: () => throwError(() => new Error('Unavailable')),
          },
        },
      ],
    );
  });

  it('registers the lazy details route', () => {
    expect(
      receiptsRoutes.find((route) => route.path === 'detailed')?.loadChildren,
    ).toBeDefined();
    expect(receiptsDetailedRoutes[0].loadComponent).toBeDefined();
  });
});
