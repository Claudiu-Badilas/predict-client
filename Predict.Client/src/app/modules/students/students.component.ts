import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  DestroyRef,
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';
import { Student, StudentRequest } from './students.model';
import { StudentsService } from './students.service';

@Component({
  selector: 'p-students',
  imports: [CommonModule, ReactiveFormsModule, TopBarComponent],
  templateUrl: './students.component.html',
  styleUrl: './students.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentsComponent {
  private readonly studentsService = inject(StudentsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly students = signal<Student[]>([]);
  readonly loading = signal(false);
  readonly loadingStudentId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deletingId = signal<number | null>(null);
  readonly editingId = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    age: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0), Validators.max(150)],
    }),
  });

  constructor() {
    this.loadStudents();
  }

  loadStudents(): void {
    this.loading.set(true);
    this.error.set(null);
    this.studentsService
      .getAll()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (students) => this.students.set(students),
        error: (error: unknown) =>
          this.error.set(
            this.getErrorMessage(error, 'Could not load students.'),
          ),
      });
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const request: StudentRequest = this.form.getRawValue();
    const studentId = this.editingId();
    const operation$ =
      studentId === null
        ? this.studentsService.create(request)
        : this.studentsService.update(studentId, request);

    this.saving.set(true);
    this.error.set(null);
    operation$
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (student) => {
          this.students.update((students) => {
            const updated =
              studentId === null
                ? [...students, student]
                : students.map((item) =>
                    item.id === student.id ? student : item,
                  );
            return updated.sort((first, second) => first.id - second.id);
          });
          this.resetForm();
        },
        error: (error: unknown) =>
          this.error.set(
            this.getErrorMessage(error, 'Could not save the student.'),
          ),
      });
  }

  edit(student: Student): void {
    this.loadingStudentId.set(student.id);
    this.error.set(null);
    this.studentsService
      .getById(student.id)
      .pipe(
        finalize(() => this.loadingStudentId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (record) => {
          this.editingId.set(record.id);
          this.form.setValue({ name: record.name, age: record.age });
        },
        error: (error: unknown) =>
          this.error.set(
            this.getErrorMessage(error, 'Could not load the student.'),
          ),
      });
  }

  cancelEdit(): void {
    this.resetForm();
  }

  delete(student: Student): void {
    if (this.deletingId() !== null) return;
    if (!window.confirm(`Delete ${student.name}?`)) return;

    this.deletingId.set(student.id);
    this.error.set(null);
    this.studentsService
      .delete(student.id)
      .pipe(
        finalize(() => this.deletingId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () =>
          this.students.update((students) =>
            students.filter((item) => item.id !== student.id),
          ),
        error: (error: unknown) =>
          this.error.set(
            this.getErrorMessage(error, 'Could not delete the student.'),
          ),
      });
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.form.reset({ name: '', age: 0 });
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error === 'string') {
      return error.error;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return fallback;
  }
}
