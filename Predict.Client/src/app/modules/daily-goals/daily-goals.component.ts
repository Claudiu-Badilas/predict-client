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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { LayoutStore } from 'src/app/store/layout.store';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import { DropdownSelectComponent } from 'src/app/shared/components/dropdown-select/dropdown-select.component';
import { DailyGoalsService } from './daily-goals.service';
import {
  ProductivityDayEntry,
  ProductivityGoal,
  ProductivityState,
  productivityStates,
} from './daily-goals.model';

interface CalendarDay {
  date: string;
  valid: boolean;
  weekday: number;
}
interface MonthLabel {
  name: string;
  start: number;
  span: number;
}

const FIRST_DAY_OF_WEEK = 1; // JavaScript Date: 0 = Sunday, 1 = Monday.

@Component({
  selector: 'p-daily-goals',
  imports: [CommonModule, TopBarComponent, DropdownSelectComponent],
  templateUrl: './daily-goals.component.html',
  styleUrl: './daily-goals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyGoalsComponent {
  private readonly service = inject(DailyGoalsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly layoutStore = inject(LayoutStore);
  private readonly currentYear = Math.max(2027, new Date().getFullYear());
  readonly year = signal(Math.max(2027, new Date().getFullYear()));
  readonly month = signal<number | null>(null);
  readonly goals = signal<ProductivityGoal[]>([]);
  readonly entries = signal<ProductivityDayEntry[]>([]);
  readonly loading = signal(false);
  readonly savingDate = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly newGoalName = signal('');
  readonly addingGoal = signal(false);
  readonly states = productivityStates;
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
          `${entry.goalKey}|${entry.date}`,
          entry.state,
        ]),
      ),
  );
  readonly selectedPeriodCount = computed(
    () => this.entries().filter((entry) => entry.state !== 'None').length,
  );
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
    const from =
      month === null
        ? `${year}-01-01`
        : `${year}-${String(month).padStart(2, '0')}-01`;
    const to =
      month === null
        ? `${year}-12-31`
        : `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    forkJoin({
      goals: this.service.getGoals(),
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
          this.goals.set(result.goals);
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

  stateFor(goal: ProductivityGoal, day: CalendarDay): ProductivityState {
    return this.entryLookup().get(`${goal.goalKey}|${day.date}`) ?? 'None';
  }

  toggleDay(goal: ProductivityGoal, day: CalendarDay): void {
    if (!day.valid || this.savingDate()) return;
    const key = `${goal.goalKey}|${day.date}`;
    const previous = this.entryLookup().get(key) ?? 'None';
    const next =
      productivityStates[
        (productivityStates.indexOf(previous) + 1) % productivityStates.length
      ];
    if (!next) return;
    const original = this.entries();
    this.entries.set([
      ...original.filter((entry) => `${entry.goalKey}|${entry.date}` !== key),
      { goalKey: goal.goalKey, date: day.date, state: next },
    ]);
    this.savingDate.set(key);
    this.service
      .setDayState(goal.goalKey, day.date, next)
      .pipe(
        finalize(() => this.savingDate.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) =>
          this.entries.update((entries) => [
            ...entries.filter(
              (entry) => `${entry.goalKey}|${entry.date}` !== key,
            ),
            saved,
          ]),
        error: (error: unknown) => {
          this.entries.set(original);
          this.error.set(this.errorMessage(error, 'Could not save this day.'));
        },
      });
  }

  addGoal(): void {
    const name = this.newGoalName().trim();
    if (!name || this.addingGoal()) return;
    this.addingGoal.set(true);
    this.service
      .createGoal({ name })
      .pipe(
        finalize(() => this.addingGoal.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (goal) => {
          this.goals.update((goals) => [...goals, goal]);
          this.newGoalName.set('');
        },
        error: (error: unknown) =>
          this.error.set(this.errorMessage(error, 'Could not add this goal.')),
      });
  }

  renameGoal(goal: ProductivityGoal): void {
    const name = window.prompt('Goal name', goal.name)?.trim();
    if (!name || name === goal.name) return;
    this.service
      .updateGoal(goal.goalKey, { name })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) =>
          this.goals.update((goals) =>
            goals.map((item) =>
              item.goalKey === updated.goalKey ? updated : item,
            ),
          ),
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not rename this goal.'),
          ),
      });
  }

  deleteGoal(goal: ProductivityGoal): void {
    if (!window.confirm(`Delete “${goal.name}” and its day history?`)) return;
    this.service
      .deleteGoal(goal.goalKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.goals.update((goals) =>
            goals.filter((item) => item.goalKey !== goal.goalKey),
          );
          this.entries.update((entries) =>
            entries.filter((entry) => entry.goalKey !== goal.goalKey),
          );
        },
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not delete this goal.'),
          ),
      });
  }

  stateLabel(state: ProductivityState): string {
    return state === 'None' ? 'No rating' : state;
  }

  private createWeeks(year: number, month: number | null): CalendarDay[][] {
    const first =
      month === null ? new Date(year, 0, 1) : new Date(year, month - 1, 1);
    const daysBeforeWeekStart = (first.getDay() - FIRST_DAY_OF_WEEK + 7) % 7;
    const start = new Date(
      first.getFullYear(),
      first.getMonth(),
      first.getDate() - daysBeforeWeekStart,
    );
    const last =
      month === null ? new Date(year, 11, 31) : new Date(year, month, 0);
    const weekCount = Math.ceil(
      ((last.getTime() - start.getTime()) / 86400000 + 1) / 7,
    );
    return Array.from({ length: weekCount }, (_, week) =>
      Array.from({ length: 7 }, (_, weekday) => {
        const date = new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + week * 7 + weekday,
        );
        const valid =
          date.getFullYear() === year &&
          (month === null || date.getMonth() === month - 1);
        return { date: this.dateKey(date), valid, weekday };
      }),
    );
  }

  private createMonthLabels(year: number, month: number | null): MonthLabel[] {
    const weeks = this.createWeeks(year, month);
    if (month !== null) {
      return [
        {
          name: new Date(year, month - 1, 1).toLocaleString('en', {
            month: 'short',
          }),
          start: 0,
          span: weeks.length,
        },
      ];
    }
    const starts = Array.from({ length: 12 }, (_, month) => {
      const date = this.dateKey(new Date(year, month, 1));
      return weeks.findIndex((week) => week.some((day) => day.date === date));
    });
    return starts.map((start, index) => ({
      name: new Date(year, index, 1).toLocaleString('en', { month: 'short' }),
      start,
      span: Math.max(1, (starts[index + 1] ?? weeks.length) - start),
    }));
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
