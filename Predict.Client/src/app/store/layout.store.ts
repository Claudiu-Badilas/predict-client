import { DestroyRef, inject } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  patchState,
  signalStore,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { filter } from 'rxjs';

export interface State {
  loading: boolean;
  activeOperations: number;
}

export const LayoutStore = signalStore(
  { providedIn: 'root' },
  withState<State>({
    loading: false,
    activeOperations: 0,
  }),
  withMethods((state) => ({
    beginOperation(): void {
      patchState(state, {
        loading: true,
        activeOperations: state.activeOperations() + 1,
      });
    },
    endOperation(): void {
      const activeOperations = Math.max(0, state.activeOperations() - 1);
      patchState(state, { activeOperations, loading: activeOperations > 0 });
    },
  })),
  withHooks({
    onInit(store) {
      const router = inject(Router);
      const destroyRef = inject(DestroyRef);

      router.events
        .pipe(
          filter(
            (event) =>
              event instanceof NavigationStart ||
              event instanceof NavigationEnd ||
              event instanceof NavigationCancel ||
              event instanceof NavigationError,
          ),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe((event) => {
          if (event instanceof NavigationStart) store.beginOperation();
          else store.endOperation();
        });
    },
  }),
);
