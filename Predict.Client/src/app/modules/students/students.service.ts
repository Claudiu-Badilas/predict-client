import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of, tap, throwError } from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { Student, StudentRequest } from './students.model';

const STUDENTS_LOCAL_DATA_KEY = 'predict-local-students-data';

@Injectable({ providedIn: 'root' })
export class StudentsService {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly storage = inject(LocalStorageService);

  getAll(): Observable<Student[]> {
    if (this.apiConfig.useLocalData()) return of(this.readStudents());
    const endpoint = this.apiConfig.endpoint('students');
    return endpoint
      ? this.http
          .get<Student[]>(endpoint)
          .pipe(tap((students) => this.writeStudents(students)))
      : this.apiUrlMissing<Student[]>();
  }

  getById(id: number): Observable<Student> {
    if (this.apiConfig.useLocalData()) {
      const student = this.readStudents().find((item) => item.id === id);
      return student ? of(student) : this.apiUrlMissing<Student>();
    }
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http
          .get<Student>(endpoint)
          .pipe(tap((student) => this.upsertStudent(student)))
      : this.apiUrlMissing<Student>();
  }

  create(request: StudentRequest): Observable<Student> {
    if (this.apiConfig.useLocalData()) {
      const students = this.readStudents();
      const student = {
        ...request,
        id: Math.max(0, ...students.map((item) => item.id)) + 1,
      };
      this.writeStudents([...students, student]);
      return of(student);
    }
    const endpoint = this.apiConfig.endpoint('students');
    return endpoint
      ? this.http
          .post<Student>(endpoint, request)
          .pipe(tap((student) => this.upsertStudent(student)))
      : this.apiUrlMissing<Student>();
  }

  update(id: number, request: StudentRequest): Observable<Student> {
    if (this.apiConfig.useLocalData()) {
      const students = this.readStudents();
      if (!students.some((student) => student.id === id))
        return this.apiUrlMissing<Student>();
      const updated = { id, ...request };
      this.writeStudents(
        students.map((student) => (student.id === id ? updated : student)),
      );
      return of(updated);
    }
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http
          .put<Student>(endpoint, request)
          .pipe(tap((student) => this.upsertStudent(student)))
      : this.apiUrlMissing<Student>();
  }

  delete(id: number): Observable<void> {
    if (this.apiConfig.useLocalData()) {
      this.writeStudents(
        this.readStudents().filter((student) => student.id !== id),
      );
      return of(void 0);
    }
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http
          .delete<void>(endpoint)
          .pipe(
            tap(() =>
              this.writeStudents(
                this.readStudents().filter((student) => student.id !== id),
              ),
            ),
          )
      : this.apiUrlMissing<void>();
  }

  private readStudents(): Student[] {
    return this.storage.getItem<Student[]>(STUDENTS_LOCAL_DATA_KEY) ?? [];
  }
  private writeStudents(students: Student[]): void {
    this.storage.setItem(STUDENTS_LOCAL_DATA_KEY, students);
  }
  private upsertStudent(student: Student): void {
    this.writeStudents([
      ...this.readStudents().filter((item) => item.id !== student.id),
      student,
    ]);
  }

  private apiUrlMissing<T>(): Observable<T> {
    return throwError(
      () => new Error('Set the Predict API URL in Settings first.'),
    );
  }
}
