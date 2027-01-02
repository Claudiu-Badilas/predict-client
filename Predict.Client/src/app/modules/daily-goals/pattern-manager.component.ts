import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { LayoutStore } from 'src/app/store/layout.store';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import { DailyGoalsService } from './daily-goals.service';
import {
  ProductivityPattern,
  ProductivityPatternState,
} from './daily-goals.model';

interface PatternDraft {
  name: string;
  states: ProductivityPatternState[];
}

@Component({
  selector: 'p-pattern-manager',
  imports: [CommonModule, RouterLink, TopBarComponent],
  templateUrl: './pattern-manager.component.html',
  styleUrl: './pattern-manager.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatternManagerComponent {
  private readonly service = inject(DailyGoalsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly layoutStore = inject(LayoutStore);
  private draftStateId = -1;

  readonly patterns = signal<ProductivityPattern[]>([]);
  readonly newPatternName = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly editingPatternId = signal<number | null>(null);
  readonly patternDraft = signal<PatternDraft | null>(null);
  readonly savingPatternId = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.layoutStore.beginOperation();
    this.service
      .getPatterns()
      .pipe(
        finalize(() => {
          this.loading.set(false);
          this.layoutStore.endOperation();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (patterns) => this.patterns.set(patterns),
        error: (error: unknown) =>
          this.error.set(this.errorMessage(error, 'Could not load patterns.')),
      });
  }

  addPattern(): void {
    const name = this.newPatternName().trim();
    if (!name || this.saving()) return;
    this.saving.set(true);
    this.service
      .createPattern({ name })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pattern) => {
          this.patterns.update((items) => [...items, pattern]);
          this.newPatternName.set('');
        },
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not create the pattern.'),
          ),
      });
  }

  startEditing(pattern: ProductivityPattern): void {
    this.error.set(null);
    this.editingPatternId.set(pattern.id);
    this.patternDraft.set({
      name: pattern.name,
      states: pattern.states.map((state) => ({ ...state })),
    });
  }

  setDraftName(name: string): void {
    this.patternDraft.update((draft) => (draft ? { ...draft, name } : draft));
  }

  setDraftStateLabel(stateId: number, label: string): void {
    this.patternDraft.update((draft) =>
      draft
        ? {
            ...draft,
            states: draft.states.map((state) =>
              state.id === stateId ? { ...state, label } : state,
            ),
          }
        : draft,
    );
  }

  setDraftStateColor(stateId: number, color: string): void {
    this.patternDraft.update((draft) =>
      draft
        ? {
            ...draft,
            states: draft.states.map((state) =>
              state.id === stateId ? { ...state, color } : state,
            ),
          }
        : draft,
    );
  }

  cancelEdit(): void {
    this.editingPatternId.set(null);
    this.patternDraft.set(null);
    this.error.set(null);
  }

  addDraftState(): void {
    this.error.set(null);
    const id = this.draftStateId--;
    this.patternDraft.update((draft) =>
      draft
        ? {
            ...draft,
            states: [
              ...draft.states,
              {
                id,
                patternId: this.editingPatternId() ?? 0,
                stateKey: '',
                label: `New state ${draft.states.filter((state) => state.id < 0).length + 1}`,
                color: '#3B82F6',
                sortOrder: draft.states.length,
              },
            ],
          }
        : draft,
    );
  }

  removeDraftState(state: ProductivityPatternState): void {
    if (
      state.id > 0 &&
      !window.confirm(
        `Remove “${state.label}” when you save? Dates using it will also be cleared.`,
      )
    )
      return;
    this.error.set(null);
    this.patternDraft.update((draft) =>
      draft
        ? {
            ...draft,
            states: draft.states
              .filter((item) => item.id !== state.id)
              .map((item, index) => ({ ...item, sortOrder: index })),
          }
        : draft,
    );
  }

  savePattern(pattern: ProductivityPattern): void {
    const draft = this.patternDraft();
    if (
      !draft ||
      this.editingPatternId() !== pattern.id ||
      this.savingPatternId() !== null
    )
      return;
    const name = draft.name.trim();
    const labels = draft.states.map((state) => state.label.trim());
    if (!name) {
      this.error.set('Pattern name is required.');
      return;
    }
    const duplicate = labels.find(
      (label, index) =>
        !label ||
        labels.some(
          (other, otherIndex) =>
            otherIndex !== index && other.toLowerCase() === label.toLowerCase(),
        ),
    );
    if (duplicate !== undefined) {
      this.error.set(
        duplicate
          ? `A state named “${duplicate}” appears more than once for ${name}.`
          : 'State names cannot be empty.',
      );
      return;
    }

    this.error.set(null);
    this.savingPatternId.set(pattern.id);
    this.service
      .updatePatternConfiguration(pattern.id, {
        name,
        states: draft.states.map((state, index) => ({
          ...state,
          id: state.id > 0 ? state.id : 0,
          label: labels[index],
          sortOrder: index,
        })),
      })
      .pipe(
        finalize(() => this.savingPatternId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.patterns.update((items) =>
            items.map((item) => (item.id === updated.id ? updated : item)),
          );
          this.editingPatternId.set(null);
          this.patternDraft.set(null);
        },
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not save this pattern.'),
          ),
      });
  }

  deletePattern(pattern: ProductivityPattern): void {
    if (
      !window.confirm(
        `Delete “${pattern.name}”, its states, and its day history?`,
      )
    )
      return;
    this.service
      .deletePattern(pattern.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () =>
          this.patterns.update((items) =>
            items.filter((item) => item.id !== pattern.id),
          ),
        error: (error: unknown) =>
          this.error.set(
            this.errorMessage(error, 'Could not delete the pattern.'),
          ),
      });
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error === 'string')
      return error.error;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
  }
}
