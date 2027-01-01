import { TestBed } from '@angular/core/testing';
import { LayoutStore } from 'src/app/store/layout.store';
import { describe, expect, it } from 'vitest';
import { SpinnerComponent } from './spinner.component';
import { expectComponentCreation } from 'src/app/testing/component-test-setup';

describe('SpinnerComponent', () => {
  it('should create', () => {
    expectComponentCreation(SpinnerComponent);
  });

  it('shows and hides immediately with the loading state', () => {
    expectComponentCreation(SpinnerComponent, (fixture) => {
      const store = TestBed.inject(LayoutStore) as unknown as {
        loading: { set(value: boolean): void };
      };
      store.loading.set(true);
      fixture.detectChanges();
      expect(fixture.componentInstance.isVisible()).toBe(true);

      store.loading.set(false);
      fixture.detectChanges();
      expect(fixture.componentInstance.isVisible()).toBe(false);
    });
  });
});
