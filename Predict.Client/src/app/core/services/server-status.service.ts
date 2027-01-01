import { HttpClient } from '@angular/common/http';
import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, tap, timeout, timer } from 'rxjs';
import { environment } from 'src/environments/environment';

const HEALTH_ENDPOINT = `${environment.apiBaseUrl}/health`;
const HEALTH_CHECK_INTERVAL_MS = 10_000;
const HEALTH_CHECK_TIMEOUT_MS = 5_000;

@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reachable = signal(false);
  private readonly healthCheckCompleted = signal(false);
  private monitoringStarted = false;

  readonly isReachable = this.reachable.asReadonly();
  readonly shouldUseServer = computed(
    () => !this.healthCheckCompleted() || this.reachable(),
  );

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
        tap((isReachable) => {
          this.reachable.set(isReachable);
          this.healthCheckCompleted.set(true);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  markReachable(): void {
    this.reachable.set(true);
    this.healthCheckCompleted.set(true);
  }

  markUnreachable(): void {
    this.reachable.set(false);
    this.healthCheckCompleted.set(true);
  }
}
