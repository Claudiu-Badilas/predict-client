import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { DropdownSelectComponent } from 'src/app/shared/components/dropdown-select/dropdown-select.component';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import { LayoutStore } from 'src/app/store/layout.store';
import { ProductivityDayEntry, ProductivityPattern } from './daily-goals.model';
import { DailyGoalsService } from './daily-goals.service';

interface CalendarDay {
  date: string;
  visible: boolean;
  valid: boolean;
  weekday: number;
}
interface MonthLabel {
  name: string;
  start: number;
  span: number;
}

const FIRST_DAY_OF_WEEK = 1;
const MONTH_CONTEXT_DAYS = 10;

@Component({
  selector: 'p-daily-goals',
  imports: [CommonModule, RouterLink, TopBarComponent, DropdownSelectComponent],
  templateUrl: './daily-goals.component.html',
  styleUrl: './daily-goals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyGoalsComponent {
  private readonly service = inject(DailyGoalsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly layoutStore = inject(LayoutStore);
  private readonly today = new Date();
  readonly todayDateKey = this.dateKey(this.today);
  private readonly currentYear = Math.max(2027, this.today.getFullYear());

  readonly year = signal(this.currentYear);
  readonly month = signal<number | null>(
    this.today.getFullYear() < 2027 ? 1 : this.today.getMonth() + 1,
  );
  readonly patterns = signal<ProductivityPattern[]>([]);
  readonly entries = signal<ProductivityDayEntry[]>([]);
  readonly loading = signal(false);
  readonly savingDate = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly pendingSyncCount = this.service.pendingSyncCount;
  readonly syncingPendingChanges = this.service.syncingPendingChanges;
  readonly years = Array.from(
    { length: this.currentYear - 2027 + 1 },
    (_, index) => 2027 + index,
  );
  readonly monthOptions = [
    'All months',
    ...Array.from({ length: 12 }, (_, index) =>
      new Date(2027, index, 1).toLocaleString('en', { month: 'long' }),
    ),
  ];
  readonly yearOptions = this.years.map(String);
  readonly selectedMonthOption = computed(
    () => this.monthOptions[this.month() ?? 0] ?? this.monthOptions[0]!,
  );
  readonly selectedYearOption = computed(() => String(this.year()));
  readonly calendarWeeks = computed(() =>
    this.createWeeks(this.year(), this.month()),
  );
  readonly monthLabels = computed(() =>
    this.createMonthLabels(this.year(), this.month()),
  );
  readonly entryLookup = computed(
    () =>
      new Map(
        this.entries().map((entry) => [
          `${entry.patternId}|${entry.date}`,
          entry,
        ]),
      ),
  );
  readonly selectedPeriodCount = computed(() => {
    const month = this.month();
    const prefix =
      month === null
        ? `${this.year()}-`
        : `${this.year()}-${String(month).padStart(2, '0')}-`;
    return this.entries().filter((entry) => entry.date.startsWith(prefix))
      .length;
  });
  readonly selectedPeriodLabel = computed(() => {
    const month = this.month();
    return month === null
      ? String(this.year())
      : `${this.monthOptions[month] ?? ''} ${this.year()}`;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.layoutStore.beginOperation();
    this.error.set(null);
    const year = this.year();
    const month = this.month();
    const visibleRange = this.visibleRange(year, month);
    const from = this.dateKey(visibleRange.from);
    const to = this.dateKey(visibleRange.to);

    forkJoin({
      patterns: this.service.getPatterns(),
      entries: this.service.getDays(from, to),
    })
      .pipe(
        finalize(() => {
          this.loading.set(false);
          this.layoutStore.endOperation();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.patterns.set(result.patterns);
          this.entries.set(result.entries);
        },
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not load your productivity map.'),
          ),
      });
  }

  changeYear(value: string): void {
    this.year.set(Number(value));
    this.load();
  }
  changeMonth(value: string): void {
    const optionIndex = this.monthOptions.indexOf(value);
    if (optionIndex < 0) return;
    this.month.set(optionIndex === 0 ? null : optionIndex);
    this.load();
  }

  stateFor(
    pattern: ProductivityPattern,
    day: CalendarDay,
  ): ProductivityDayEntry | undefined {
    return this.entryLookup().get(`${pattern.id}|${day.date}`);
  }

  dayNumber(day: CalendarDay): number {
    return Number(day.date.slice(8, 10));
  }

  isSelectedMonth(day: CalendarDay): boolean {
    const month = this.month();
    return (
      month !== null &&
      day.date.startsWith(`${this.year()}-${String(month).padStart(2, '0')}-`)
    );
  }

  toggleDay(pattern: ProductivityPattern, day: CalendarDay): void {
    if (!day.valid || this.savingDate()) return;
    const key = `${pattern.id}|${day.date}`;
    const current = this.entryLookup().get(key);
    const states = [...pattern.states].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const next = current
      ? states[states.findIndex((state) => state.id === current.stateId) + 1]
      : states[0];
    const original = this.entries();
    this.savingDate.set(key);

    if (!next) {
      if (!current) {
        this.savingDate.set(null);
        return;
      }
      this.entries.set(
        original.filter((entry) => `${entry.patternId}|${entry.date}` !== key),
      );
      this.service
        .clearDayState(pattern.id, day.date)
        .pipe(
          finalize(() => this.savingDate.set(null)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          error: (error: unknown) => {
            this.entries.set(original);
            this.error.set(
              this.errorMessage(error, 'Could not clear this day.'),
            );
          },
        });
      return;
    }

    const optimistic: ProductivityDayEntry = {
      patternId: pattern.id,
      date: day.date,
      stateId: next.id,
      stateKey: next.stateKey,
      stateLabel: next.label,
      color: next.color,
    };
    this.entries.set([
      ...original.filter((entry) => `${entry.patternId}|${entry.date}` !== key),
      optimistic,
    ]);
    this.service
      .setDayState(pattern.id, day.date, next.id)
      .pipe(
        finalize(() => this.savingDate.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) =>
          this.entries.update((entries) => [
            ...entries.filter(
              (entry) => `${entry.patternId}|${entry.date}` !== key,
            ),
            saved,
          ]),
        error: (error: unknown) => {
          this.entries.set(original);
          this.error.set(this.errorMessage(error, 'Could not save this day.'));
        },
      });
  }

  private createWeeks(year: number, month: number | null): CalendarDay[][] {
    const range = this.visibleRange(year, month);
    const daysBeforeWeekStart =
      (range.from.getDay() - FIRST_DAY_OF_WEEK + 7) % 7;
    const start = new Date(
      range.from.getFullYear(),
      range.from.getMonth(),
      range.from.getDate() - daysBeforeWeekStart,
    );
    const weekCount = Math.ceil(
      ((range.to.getTime() - start.getTime()) / 86400000 + 1) / 7,
    );
    return Array.from({ length: weekCount }, (_, week) =>
      Array.from({ length: 7 }, (_, weekday) => {
        const date = new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + week * 7 + weekday,
        );
        const visible =
          date >= range.from &&
          date <= range.to &&
          (month !== null || date.getFullYear() === year);
        const valid = visible && date >= new Date(2027, 0, 1);
        return { date: this.dateKey(date), visible, valid, weekday };
      }),
    );
  }

  private createMonthLabels(year: number, month: number | null): MonthLabel[] {
    const weeks = this.createWeeks(year, month);
    const range = this.visibleRange(year, month);
    const cursor = new Date(range.from.getFullYear(), range.from.getMonth(), 1);
    const months: Array<{ name: string; date: string; start: number }> = [];
    while (cursor <= range.to) {
      const monthStart = cursor < range.from ? range.from : cursor;
      const date = this.dateKey(monthStart);
      months.push({
        name: cursor.toLocaleString('en', { month: 'short' }),
        date,
        start: weeks.findIndex((week) => week.some((day) => day.date === date)),
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return months.map((item, index) => ({
      name: item.name,
      start: Math.max(0, item.start),
      span: Math.max(
        1,
        (months[index + 1]?.start ?? weeks.length) - Math.max(0, item.start),
      ),
    }));
  }

  private visibleRange(
    year: number,
    month: number | null,
  ): { from: Date; to: Date } {
    if (month === null)
      return { from: new Date(year, 0, 1), to: new Date(year, 11, 31) };
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 0);
    const from = new Date(
      year,
      month - 1,
      monthStart.getDate() - MONTH_CONTEXT_DAYS,
    );
    const minimumDate = new Date(2027, 0, 1);
    if (from < minimumDate) from.setTime(minimumDate.getTime());
    const to = new Date(year, month, monthStart.getDate() + MONTH_CONTEXT_DAYS);
    return { from, to };
  }

  private dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error === 'string')
      return error.error;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
  }
}
