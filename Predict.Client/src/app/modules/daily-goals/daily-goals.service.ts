import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import {
  ProductivityDayEntry,
  ProductivityPattern,
  ProductivityPatternConfigurationRequest,
  ProductivityPatternRequest,
  ProductivityPatternState,
  ProductivityPatternStateRequest,
} from './daily-goals.model';

@Injectable({ providedIn: 'root' })
export class DailyGoalsService {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfigService);

  getPatterns(): Observable<ProductivityPattern[]> {
    const url = this.apiConfig.endpoint('productivity/patterns');
    return url
      ? this.http.get<ProductivityPattern[]>(url)
      : this.missingApi<ProductivityPattern[]>();
  }

  getDays(from: string, to: string): Observable<ProductivityDayEntry[]> {
    const url = this.apiConfig.endpoint(
      `productivity/days?from=${from}&to=${to}`,
    );
    return url
      ? this.http.get<ProductivityDayEntry[]>(url)
      : this.missingApi<ProductivityDayEntry[]>();
  }

  createPattern(
    request: ProductivityPatternRequest,
  ): Observable<ProductivityPattern> {
    const url = this.apiConfig.endpoint('productivity/patterns');
    return url
      ? this.http.post<ProductivityPattern>(url, request)
      : this.missingApi<ProductivityPattern>();
  }

  updatePattern(
    id: number,
    request: ProductivityPatternRequest,
  ): Observable<ProductivityPattern> {
    const url = this.apiConfig.endpoint(`productivity/patterns/${id}`);
    return url
      ? this.http.put<ProductivityPattern>(url, request)
      : this.missingApi<ProductivityPattern>();
  }

  updatePatternConfiguration(
    id: number,
    request: ProductivityPatternConfigurationRequest,
  ): Observable<ProductivityPattern> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${id}/configuration`,
    );
    return url
      ? this.http.put<ProductivityPattern>(url, request)
      : this.missingApi<ProductivityPattern>();
  }

  deletePattern(id: number): Observable<void> {
    const url = this.apiConfig.endpoint(`productivity/patterns/${id}`);
    return url ? this.http.delete<void>(url) : this.missingApi<void>();
  }

  createState(
    patternId: number,
    request: ProductivityPatternStateRequest,
  ): Observable<ProductivityPatternState> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states`,
    );
    return url
      ? this.http.post<ProductivityPatternState>(url, request)
      : this.missingApi<ProductivityPatternState>();
  }

  updateState(
    patternId: number,
    stateId: number,
    request: ProductivityPatternStateRequest,
  ): Observable<ProductivityPatternState> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states/${stateId}`,
    );
    return url
      ? this.http.put<ProductivityPatternState>(url, request)
      : this.missingApi<ProductivityPatternState>();
  }

  deleteState(patternId: number, stateId: number): Observable<void> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states/${stateId}`,
    );
    return url ? this.http.delete<void>(url) : this.missingApi<void>();
  }

  setDayState(
    patternId: number,
    date: string,
    stateId: number,
  ): Observable<ProductivityDayEntry> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/days/${date}`,
    );
    return url
      ? this.http.put<ProductivityDayEntry>(url, { stateId })
      : this.missingApi<ProductivityDayEntry>();
  }

  clearDayState(patternId: number, date: string): Observable<void> {
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/days/${date}`,
    );
    return url ? this.http.delete<void>(url) : this.missingApi<void>();
  }

  private missingApi<T>(): Observable<T> {
    return throwError(
      () => new Error('Set the Predict API URL in Settings first.'),
    );
  }
}
