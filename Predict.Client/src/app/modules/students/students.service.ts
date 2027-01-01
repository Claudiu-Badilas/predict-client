import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { Student, StudentRequest } from './students.model';

@Injectable({ providedIn: 'root' })
export class StudentsService {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfigService);

  getAll(): Observable<Student[]> {
    const endpoint = this.apiConfig.endpoint('students');
    return endpoint
      ? this.http.get<Student[]>(endpoint)
      : this.apiUrlMissing<Student[]>();
  }

  getById(id: number): Observable<Student> {
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http.get<Student>(endpoint)
      : this.apiUrlMissing<Student>();
  }

  create(request: StudentRequest): Observable<Student> {
    const endpoint = this.apiConfig.endpoint('students');
    return endpoint
      ? this.http.post<Student>(endpoint, request)
      : this.apiUrlMissing<Student>();
  }

  update(id: number, request: StudentRequest): Observable<Student> {
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http.put<Student>(endpoint, request)
      : this.apiUrlMissing<Student>();
  }

  delete(id: number): Observable<void> {
    const endpoint = this.apiConfig.endpoint(`students/${id}`);
    return endpoint
      ? this.http.delete<void>(endpoint)
      : this.apiUrlMissing<void>();
  }

  private apiUrlMissing<T>(): Observable<T> {
    return throwError(
      () => new Error('Set the Predict API URL in Settings first.'),
    );
  }
}
