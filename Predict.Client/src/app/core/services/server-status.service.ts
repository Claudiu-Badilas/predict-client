import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, tap, timeout, timer } from 'rxjs';

const HEALTH_ENDPOINT = 'https://localhost:8080/api/v1/health';
const HEALTH_CHECK_INTERVAL_MS = 10_000;
const HEALTH_CHECK_TIMEOUT_MS = 5_000;

@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reachable = signal(false);
  private monitoringStarted = false;

  readonly isReachable = this.reachable.asReadonly();

  startMonitoring(): void {
    if (this.monitoringStarted) return;
    this.monitoringStarted = true;

    timer(0, HEALTH_CHECK_INTERVAL_MS)
      .pipe(
        switchMap(() =>
          this.http.get<void>(HEALTH_ENDPOINT).pipe(
            timeout({ first: HEALTH_CHECK_TIMEOUT_MS }),
            map(() => true),
            catchError(() => of(false)),
          ),
        ),
        tap((isReachable) => this.reachable.set(isReachable)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
