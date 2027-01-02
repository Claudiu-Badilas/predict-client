import { HttpErrorResponse } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  concatMap,
  EMPTY,
  filter,
  finalize,
  ignoreElements,
  Observable,
  of,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import {
  ProductivityDayEntry,
  ProductivityPattern,
  ProductivityPatternConfigurationRequest,
  ProductivityPatternRequest,
  ProductivityPatternState,
  ProductivityPatternStateRequest,
} from './daily-goals.model';

const ROUTINES_STORAGE_KEY = 'predict-local-routines';
const ROUTINE_DAYS_STORAGE_KEY = 'predict-local-routine-days';
const ROUTINE_PENDING_CHANGES_KEY = 'predict-local-routine-pending-changes';

interface PendingDayChange {
  id: string;
  type: 'set' | 'clear';
  patternId: number;
  date: string;
  stateId?: number;
}

@Injectable({ providedIn: 'root' })
export class DailyGoalsService {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly storage = inject(LocalStorageService);
  private readonly serverStatus = inject(ServerStatusService);
  private readonly destroyRef = inject(DestroyRef);
  private syncInProgress = false;
  readonly pendingSyncCount = signal(this.readPendingDayChanges().length);
  readonly syncingPendingChanges = signal(false);

  constructor() {
    timer(0, 5_000)
      .pipe(
        filter(
          () =>
            this.serverStatus.shouldUseServer() &&
            !this.apiConfig.useLocalData(),
        ),
        concatMap(() => this.flushPendingDayChanges()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  getPatterns(): Observable<ProductivityPattern[]> {
    if (this.shouldUseLocalData()) return of(this.readPatterns());
    const url = this.apiConfig.endpoint('productivity/patterns');
    return url
      ? this.http.get<ProductivityPattern[]>(url).pipe(
          tap((patterns) => {
            this.serverStatus.markReachable();
            this.writePatterns(patterns);
          }),
          catchError((error: unknown) =>
            this.useLocalOnConnectionFailure(error, () =>
              of(this.readPatterns()),
            ),
          ),
        )
      : this.missingApi<ProductivityPattern[]>();
  }

  getDays(from: string, to: string): Observable<ProductivityDayEntry[]> {
    if (this.shouldUseLocalData())
      return of(
        this.readDays().filter(
          (entry) => entry.date >= from && entry.date <= to,
        ),
      );
    const url = this.apiConfig.endpoint(
      `productivity/days?from=${from}&to=${to}`,
    );
    return url
      ? this.http.get<ProductivityDayEntry[]>(url).pipe(
          tap((entries) => {
            this.serverStatus.markReachable();
            this.mergeDays(entries, from, to);
          }),
          catchError((error: unknown) =>
            this.useLocalOnConnectionFailure(error, () =>
              of(
                this.readDays().filter(
                  (entry) => entry.date >= from && entry.date <= to,
                ),
              ),
            ),
          ),
        )
      : this.missingApi<ProductivityDayEntry[]>();
  }

  createPattern(
    request: ProductivityPatternRequest,
  ): Observable<ProductivityPattern> {
    if (this.shouldUseLocalData()) {
      const patterns = this.readPatterns();
      const id = this.nextId(patterns.map((pattern) => pattern.id));
      const pattern = {
        id,
        patternKey: this.makeKey(
          request.name,
          patterns.map((item) => item.patternKey),
        ),
        name: request.name.trim(),
        sortOrder: patterns.length,
        states: this.defaultStates(
          id,
          this.nextId(
            patterns.flatMap((item) => item.states.map((state) => state.id)),
          ),
        ),
      };
      this.writePatterns([...patterns, pattern]);
      return of(pattern);
    }
    const url = this.apiConfig.endpoint('productivity/patterns');
    return url
      ? this.http
          .post<ProductivityPattern>(url, request)
          .pipe(tap((pattern) => this.upsertPattern(pattern)))
      : this.missingApi<ProductivityPattern>();
  }

  updatePattern(
    id: number,
    request: ProductivityPatternRequest,
  ): Observable<ProductivityPattern> {
    if (this.shouldUseLocalData()) {
      const pattern = this.readPatterns().find((item) => item.id === id);
      if (!pattern) return this.missingApi<ProductivityPattern>();
      const updated = { ...pattern, name: request.name.trim() };
      this.writePatterns(
        this.readPatterns().map((item) => (item.id === id ? updated : item)),
      );
      return of(updated);
    }
    const url = this.apiConfig.endpoint(`productivity/patterns/${id}`);
    return url
      ? this.http
          .put<ProductivityPattern>(url, request)
          .pipe(tap((pattern) => this.upsertPattern(pattern)))
      : this.missingApi<ProductivityPattern>();
  }

  updatePatternConfiguration(
    id: number,
    request: ProductivityPatternConfigurationRequest,
  ): Observable<ProductivityPattern> {
    if (this.shouldUseLocalData()) {
      const patterns = this.readPatterns();
      const pattern = patterns.find((item) => item.id === id);
      if (!pattern) return this.missingApi<ProductivityPattern>();
      let nextStateId = this.nextId(
        patterns.flatMap((item) => item.states.map((state) => state.id)),
      );
      const usedStateKeys = pattern.states
        .filter((state) => request.states.some((item) => item.id === state.id))
        .map((state) => state.stateKey);
      const states: ProductivityPatternState[] = request.states.map(
        (state, index) => {
          const existing = pattern.states.find((item) => item.id === state.id);
          const newState = !existing;
          const stateKey =
            existing?.stateKey ?? this.makeKey(state.label, usedStateKeys);
          if (newState) usedStateKeys.push(stateKey);
          return {
            id: newState ? nextStateId++ : state.id,
            patternId: id,
            stateKey,
            label: state.label.trim(),
            color: state.color,
            sortOrder: index,
          };
        },
      );
      const updated = { ...pattern, name: request.name.trim(), states };
      this.writePatterns(
        patterns.map((item) => (item.id === id ? updated : item)),
      );
      this.writeDays(
        this.readDays().filter(
          (entry) =>
            entry.patternId !== id ||
            states.some((state) => state.id === entry.stateId),
        ),
      );
      return of(updated);
    }
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${id}/configuration`,
    );
    return url
      ? this.http.put<ProductivityPattern>(url, request).pipe(
          tap((pattern) => {
            this.upsertPattern(pattern);
            const stateIds = new Set(pattern.states.map((state) => state.id));
            this.writeDays(
              this.readDays().filter(
                (entry) =>
                  entry.patternId !== id || stateIds.has(entry.stateId),
              ),
            );
          }),
        )
      : this.missingApi<ProductivityPattern>();
  }

  deletePattern(id: number): Observable<void> {
    if (this.shouldUseLocalData()) {
      this.writePatterns(this.readPatterns().filter((item) => item.id !== id));
      this.writeDays(this.readDays().filter((item) => item.patternId !== id));
      return of(void 0);
    }
    const url = this.apiConfig.endpoint(`productivity/patterns/${id}`);
    return url
      ? this.http.delete<void>(url).pipe(
          tap(() => {
            this.writePatterns(
              this.readPatterns().filter((item) => item.id !== id),
            );
            this.writeDays(
              this.readDays().filter((item) => item.patternId !== id),
            );
          }),
        )
      : this.missingApi<void>();
  }

  createState(
    patternId: number,
    request: ProductivityPatternStateRequest,
  ): Observable<ProductivityPatternState> {
    if (this.shouldUseLocalData()) {
      const patterns = this.readPatterns();
      const pattern = patterns.find((item) => item.id === patternId);
      if (!pattern) return this.missingApi<ProductivityPatternState>();
      const state: ProductivityPatternState = {
        id: this.nextId(
          patterns.flatMap((item) => item.states.map((state) => state.id)),
        ),
        patternId,
        stateKey: this.makeKey(
          request.label,
          pattern.states.map((item) => item.stateKey),
        ),
        label: request.label.trim(),
        color: request.color,
        sortOrder: pattern.states.length,
      };
      this.writePatterns(
        patterns.map((item) =>
          item.id === patternId
            ? { ...item, states: [...item.states, state] }
            : item,
        ),
      );
      return of(state);
    }
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states`,
    );
    return url
      ? this.http
          .post<ProductivityPatternState>(url, request)
          .pipe(tap((state) => this.upsertState(patternId, state)))
      : this.missingApi<ProductivityPatternState>();
  }

  updateState(
    patternId: number,
    stateId: number,
    request: ProductivityPatternStateRequest,
  ): Observable<ProductivityPatternState> {
    if (this.shouldUseLocalData()) {
      const patterns = this.readPatterns();
      const pattern = patterns.find((item) => item.id === patternId);
      const state = pattern?.states.find((item) => item.id === stateId);
      if (!pattern || !state)
        return this.missingApi<ProductivityPatternState>();
      const updated = {
        ...state,
        label: request.label.trim(),
        color: request.color,
      };
      this.writePatterns(
        patterns.map((item) =>
          item.id === patternId
            ? {
                ...item,
                states: item.states.map((option) =>
                  option.id === stateId ? updated : option,
                ),
              }
            : item,
        ),
      );
      this.writeDays(
        this.readDays().map((entry) =>
          entry.patternId === patternId && entry.stateId === stateId
            ? { ...entry, stateLabel: updated.label, color: updated.color }
            : entry,
        ),
      );
      return of(updated);
    }
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states/${stateId}`,
    );
    return url
      ? this.http.put<ProductivityPatternState>(url, request).pipe(
          tap((state) => {
            this.upsertState(patternId, state);
            this.writeDays(
              this.readDays().map((entry) =>
                entry.patternId === patternId && entry.stateId === state.id
                  ? { ...entry, stateLabel: state.label, color: state.color }
                  : entry,
              ),
            );
          }),
        )
      : this.missingApi<ProductivityPatternState>();
  }

  deleteState(patternId: number, stateId: number): Observable<void> {
    if (this.shouldUseLocalData()) {
      this.writePatterns(
        this.readPatterns().map((pattern) =>
          pattern.id === patternId
            ? {
                ...pattern,
                states: pattern.states.filter((state) => state.id !== stateId),
              }
            : pattern,
        ),
      );
      this.writeDays(
        this.readDays().filter(
          (entry) => entry.patternId !== patternId || entry.stateId !== stateId,
        ),
      );
      return of(void 0);
    }
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/states/${stateId}`,
    );
    return url
      ? this.http.delete<void>(url).pipe(
          tap(() => {
            this.writePatterns(
              this.readPatterns().map((pattern) =>
                pattern.id === patternId
                  ? {
                      ...pattern,
                      states: pattern.states.filter(
                        (state) => state.id !== stateId,
                      ),
                    }
                  : pattern,
              ),
            );
            this.writeDays(
              this.readDays().filter(
                (entry) =>
                  entry.patternId !== patternId || entry.stateId !== stateId,
              ),
            );
          }),
        )
      : this.missingApi<void>();
  }

  setDayState(
    patternId: number,
    date: string,
    stateId: number,
  ): Observable<ProductivityDayEntry> {
    if (this.shouldUseLocalData())
      return this.setLocalDayState(patternId, date, stateId);
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/days/${date}`,
    );
    return url
      ? this.http.put<ProductivityDayEntry>(url, { stateId }).pipe(
          tap((entry) => {
            this.serverStatus.markReachable();
            this.removePendingDayChanges(patternId, date);
            this.writeDays([
              ...this.readDays().filter(
                (item) => item.patternId !== patternId || item.date !== date,
              ),
              entry,
            ]);
          }),
          catchError((error: unknown) =>
            this.useLocalOnConnectionFailure(error, () =>
              this.setLocalDayState(patternId, date, stateId),
            ),
          ),
        )
      : this.missingApi<ProductivityDayEntry>();
  }

  clearDayState(patternId: number, date: string): Observable<void> {
    if (this.shouldUseLocalData())
      return this.clearLocalDayState(patternId, date);
    const url = this.apiConfig.endpoint(
      `productivity/patterns/${patternId}/days/${date}`,
    );
    return url
      ? this.http.delete<void>(url).pipe(
          tap(() => {
            this.serverStatus.markReachable();
            this.removePendingDayChanges(patternId, date);
            this.writeDays(
              this.readDays().filter(
                (item) => item.patternId !== patternId || item.date !== date,
              ),
            );
          }),
          catchError((error: unknown) =>
            this.useLocalOnConnectionFailure(error, () =>
              this.clearLocalDayState(patternId, date),
            ),
          ),
        )
      : this.missingApi<void>();
  }

  private missingApi<T>(): Observable<T> {
    return throwError(
      () => new Error('Set the Predict API URL in Settings first.'),
    );
  }

  private readPatterns(): ProductivityPattern[] {
    return (
      this.storage.getItem<ProductivityPattern[]>(ROUTINES_STORAGE_KEY) ?? []
    );
  }
  private writePatterns(patterns: ProductivityPattern[]): void {
    this.storage.setItem(ROUTINES_STORAGE_KEY, patterns);
  }
  private readDays(): ProductivityDayEntry[] {
    return (
      this.storage.getItem<ProductivityDayEntry[]>(ROUTINE_DAYS_STORAGE_KEY) ??
      []
    );
  }
  private writeDays(entries: ProductivityDayEntry[]): void {
    this.storage.setItem(ROUTINE_DAYS_STORAGE_KEY, entries);
  }
  private mergeDays(
    entries: ProductivityDayEntry[],
    from: string,
    to: string,
  ): void {
    this.writeDays([
      ...this.readDays().filter(
        (entry) => entry.date < from || entry.date > to,
      ),
      ...entries,
    ]);
  }
  private shouldUseLocalData(): boolean {
    return (
      this.apiConfig.useLocalData() || !this.serverStatus.shouldUseServer()
    );
  }
  private useLocalOnConnectionFailure<T>(
    error: unknown,
    fallback: () => Observable<T>,
  ): Observable<T> {
    if (
      error instanceof HttpErrorResponse &&
      (error.status === 0 || error.status >= 500)
    ) {
      this.serverStatus.markUnreachable();
      return fallback();
    }
    return throwError(() => error);
  }
  private setLocalDayState(
    patternId: number,
    date: string,
    stateId: number,
  ): Observable<ProductivityDayEntry> {
    const state = this.readPatterns()
      .find((item) => item.id === patternId)
      ?.states.find((item) => item.id === stateId);
    if (!state) return this.missingApi<ProductivityDayEntry>();
    const entry: ProductivityDayEntry = {
      patternId,
      date,
      stateId,
      stateKey: state.stateKey,
      stateLabel: state.label,
      color: state.color,
    };
    this.writeDays([
      ...this.readDays().filter(
        (item) => item.patternId !== patternId || item.date !== date,
      ),
      entry,
    ]);
    this.enqueuePendingDayChange({ type: 'set', patternId, date, stateId });
    return of(entry);
  }
  private clearLocalDayState(
    patternId: number,
    date: string,
  ): Observable<void> {
    this.writeDays(
      this.readDays().filter(
        (item) => item.patternId !== patternId || item.date !== date,
      ),
    );
    this.enqueuePendingDayChange({ type: 'clear', patternId, date });
    return of(void 0);
  }
  private flushPendingDayChanges(): Observable<never> {
    if (this.syncInProgress || !this.apiConfig.endpoint('productivity'))
      return EMPTY;
    const pending = this.readPendingDayChanges();
    if (pending.length === 0) return EMPTY;
    this.syncInProgress = true;
    this.syncingPendingChanges.set(true);
    return of(...pending).pipe(
      concatMap((change) => {
        if (
          !this.serverStatus.shouldUseServer() ||
          this.apiConfig.useLocalData()
        )
          return EMPTY;
        const url = this.apiConfig.endpoint(
          `productivity/patterns/${change.patternId}/days/${change.date}`,
        );
        if (!url) return EMPTY;
        if (change.type === 'set') {
          return this.http
            .put<ProductivityDayEntry>(url, { stateId: change.stateId })
            .pipe(
              tap((saved) => {
                this.removePendingChange(change.id);
                this.writeDays([
                  ...this.readDays().filter(
                    (item) =>
                      item.patternId !== change.patternId ||
                      item.date !== change.date,
                  ),
                  saved,
                ]);
              }),
              catchError((error: unknown) =>
                this.handlePendingSyncError(error),
              ),
            );
        }
        return this.http.delete<void>(url).pipe(
          tap(() => {
            this.removePendingChange(change.id);
            this.writeDays(
              this.readDays().filter(
                (item) =>
                  item.patternId !== change.patternId ||
                  item.date !== change.date,
              ),
            );
          }),
          catchError((error: unknown) => this.handlePendingSyncError(error)),
        );
      }),
      ignoreElements(),
      finalize(() => {
        this.syncInProgress = false;
        this.syncingPendingChanges.set(false);
      }),
    );
  }
  private readPendingDayChanges(): PendingDayChange[] {
    return (
      this.storage.getItem<PendingDayChange[]>(ROUTINE_PENDING_CHANGES_KEY) ??
      []
    );
  }
  private writePendingDayChanges(changes: PendingDayChange[]): void {
    this.storage.setItem(ROUTINE_PENDING_CHANGES_KEY, changes);
    this.pendingSyncCount.set(changes.length);
  }
  private enqueuePendingDayChange(change: Omit<PendingDayChange, 'id'>): void {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.writePendingDayChanges([
      ...this.readPendingDayChanges().filter(
        (item) =>
          item.patternId !== change.patternId || item.date !== change.date,
      ),
      { ...change, id },
    ]);
  }
  private removePendingChange(id: string): void {
    this.writePendingDayChanges(
      this.readPendingDayChanges().filter((item) => item.id !== id),
    );
  }
  private removePendingDayChanges(patternId: number, date: string): void {
    this.writePendingDayChanges(
      this.readPendingDayChanges().filter(
        (item) => item.patternId !== patternId || item.date !== date,
      ),
    );
  }
  private handlePendingSyncError(error: unknown): Observable<never> {
    if (
      error instanceof HttpErrorResponse &&
      (error.status === 0 || error.status >= 500)
    )
      this.serverStatus.markUnreachable();
    return EMPTY;
  }
  private upsertPattern(pattern: ProductivityPattern): void {
    this.writePatterns([
      ...this.readPatterns().filter((item) => item.id !== pattern.id),
      pattern,
    ]);
  }
  private upsertState(
    patternId: number,
    state: ProductivityPatternState,
  ): void {
    this.writePatterns(
      this.readPatterns().map((pattern) =>
        pattern.id === patternId
          ? {
              ...pattern,
              states: [
                ...pattern.states.filter((item) => item.id !== state.id),
                state,
              ].sort((a, b) => a.sortOrder - b.sortOrder),
            }
          : pattern,
      ),
    );
  }
  private nextId(ids: number[]): number {
    return Math.max(0, ...ids) + 1;
  }
  private makeKey(label: string, used: string[]): string {
    const base =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 50) || 'item';
    const usedKeys = new Set(used.map((item) => item.toLowerCase()));
    let key = base;
    for (let suffix = 2; usedKeys.has(key); suffix++)
      key = `${base.slice(0, 55 - String(suffix).length)}-${suffix}`;
    return key;
  }
  private defaultStates(
    patternId: number,
    firstStateId: number,
  ): ProductivityPatternState[] {
    return [
      { key: 'bad', label: 'Bad', color: '#DC5353' },
      { key: 'low', label: 'Low', color: '#E9A23B' },
      { key: 'good', label: 'Good', color: '#A3C94A' },
      { key: 'great', label: 'Great', color: '#42B76A' },
      { key: 'achieved', label: 'Achieved', color: '#176B3A' },
    ].map((state, sortOrder) => ({
      id: firstStateId + sortOrder,
      patternId,
      stateKey: state.key,
      label: state.label,
      color: state.color,
      sortOrder,
    }));
  }
}
