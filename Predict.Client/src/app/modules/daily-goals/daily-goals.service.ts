import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import {
  ProductivityDayEntry,
  ProductivityGoal,
  ProductivityGoalRequest,
  ProductivityState,
} from './daily-goals.model';

@Injectable({ providedIn: 'root' })
export class DailyGoalsService {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfigService);

  getGoals(): Observable<ProductivityGoal[]> {
    const url = this.apiConfig.endpoint('productivity/goals');
    return url
      ? this.http.get<ProductivityGoal[]>(url)
      : this.missingApi<ProductivityGoal[]>();
  }

  getDays(from: string, to: string): Observable<ProductivityDayEntry[]> {
    const url = this.apiConfig.endpoint(
      `productivity/days?from=${from}&to=${to}`,
    );
    return url
      ? this.http.get<ProductivityDayEntry[]>(url)
      : this.missingApi<ProductivityDayEntry[]>();
  }

  createGoal(request: ProductivityGoalRequest): Observable<ProductivityGoal> {
    const url = this.apiConfig.endpoint('productivity/goals');
    return url
      ? this.http.post<ProductivityGoal>(url, request)
      : this.missingApi<ProductivityGoal>();
  }

  updateGoal(
    key: string,
    request: ProductivityGoalRequest,
  ): Observable<ProductivityGoal> {
    const url = this.apiConfig.endpoint(
      `productivity/goals/${encodeURIComponent(key)}`,
    );
    return url
      ? this.http.put<ProductivityGoal>(url, request)
      : this.missingApi<ProductivityGoal>();
  }

  deleteGoal(key: string): Observable<void> {
    const url = this.apiConfig.endpoint(
      `productivity/goals/${encodeURIComponent(key)}`,
    );
    return url ? this.http.delete<void>(url) : this.missingApi<void>();
  }

  setDayState(
    key: string,
    date: string,
    state: ProductivityState,
  ): Observable<ProductivityDayEntry> {
    const url = this.apiConfig.endpoint(
      `productivity/goals/${encodeURIComponent(key)}/days/${date}`,
    );
    return url
      ? this.http.put<ProductivityDayEntry>(url, { state })
      : this.missingApi<ProductivityDayEntry>();
  }

  private missingApi<T>(): Observable<T> {
    return throwError(
      () => new Error('Set the Predict API URL in Settings first.'),
    );
  }
}
