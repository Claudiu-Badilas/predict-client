import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  filter,
  map,
  of,
  switchMap,
  tap,
  timeout,
  timer,
} from 'rxjs';
import { ApiConfigService } from './api-config.service';
import { ToastStore } from 'src/app/core/toast-notifications/toast.store';
import { ToastType } from 'src/app/core/toast-notifications/models/toast-type.model';

const HEALTH_CHECK_INTERVAL_MS = 10_000;
const HEALTH_CHECK_TIMEOUT_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly toastStore = inject(ToastStore);
  private readonly reachable = signal(false);
  private readonly healthCheckCompleted = signal(false);
  private healthFailureNotified = false;
  private monitoringStarted = false;

  readonly isReachable = this.reachable.asReadonly();
  readonly shouldUseServer = computed(
    () =>
      !this.apiConfig.useLocalData() &&
      (!this.healthCheckCompleted() || this.reachable()),
  );

  startMonitoring(): void {
    if (this.monitoringStarted) return;
    this.monitoringStarted = true;

    timer(0, HEALTH_CHECK_INTERVAL_MS)
      .pipe(
        filter(
          () =>
            this.apiConfig.apiBaseUrl() !== null &&
            !this.apiConfig.useLocalData(),
        ),
        switchMap(() => this.checkHealth()),
        tap((isReachable) => {
          if (isReachable) this.healthFailureNotified = false;
          this.reachable.set(isReachable);
          this.healthCheckCompleted.set(true);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  markReachable(): void {
    this.healthFailureNotified = false;
    this.reachable.set(true);
    this.healthCheckCompleted.set(true);
  }

  markUnreachable(): void {
    this.healthFailureNotified = false;
    this.reachable.set(false);
    this.healthCheckCompleted.set(true);
  }

  checkHealthNow() {
    if (this.apiConfig.useLocalData()) return of(false);
    return this.checkHealth().pipe(
      tap((isReachable) => {
        if (isReachable) this.healthFailureNotified = false;
        this.reachable.set(isReachable);
        this.healthCheckCompleted.set(true);
      }),
    );
  }

  private checkHealth() {
    const healthEndpoint = this.apiConfig.endpoint('health');
    if (!healthEndpoint) {
      this.healthFailureNotified = false;
      return of(false);
    }

    return this.http.get<void>(healthEndpoint).pipe(
      timeout({ first: HEALTH_CHECK_TIMEOUT_MS }),
      map(() => true),
      catchError((error: unknown) => {
        if (!this.healthFailureNotified) {
          this.toastStore.show(
            this.getHealthErrorMessage(error),
            ToastType.Error,
          );
          this.healthFailureNotified = true;
        }
        return of(false);
      }),
    );
  }

  private getHealthErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseBody = error.error;
      if (typeof responseBody === 'string' && responseBody.trim()) {
        return `Predict API health check failed: ${responseBody.trim()}`;
      }

      if (responseBody && typeof responseBody === 'object') {
        const details = responseBody as Record<string, unknown>;
        const message =
          details['detail'] ?? details['message'] ?? details['title'];
        if (typeof message === 'string' && message.trim()) {
          return `Predict API health check failed: ${message.trim()}`;
        }
      }

      return `Predict API health check failed: ${error.message}`;
    }

    if (error instanceof Error) {
      return `Predict API health check failed: ${error.message}`;
    }

    return 'Predict API health check failed.';
  }
}
