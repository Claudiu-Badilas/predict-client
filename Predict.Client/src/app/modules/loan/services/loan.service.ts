import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defer, from, Observable, throwError } from 'rxjs';
import { catchError, map, mergeMap, tap } from 'rxjs/operators';
import {
  EncryptedData,
  EncryptionService,
} from 'src/app/core/services/encryption.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import { environment } from 'src/environments/environment';
import { RepaymentSchedule, RepaymentScheduleDto } from '../models/loan.model';

export const LoanEncryptionKeyBase64 = 'LoanEncryptionKeyBase64';

@Injectable({ providedIn: 'root' })
export class LoanService {
  constructor(
    private readonly _httpClient: HttpClient,
    private readonly _encryptionService: EncryptionService,
    private readonly _serverStatus: ServerStatusService,
  ) {}

  getRepaymentSchedules(): Observable<RepaymentSchedule[]> {
    const localData$ = this.getRepaymentScheduleDtos();
    const serverData$ = this._httpClient
      .get<RepaymentScheduleDto[]>(`${environment.apiBaseUrl}/loan/bcr`)
      .pipe(tap(() => this._serverStatus.markReachable()));
    const source$ = defer(() =>
      this._serverStatus.shouldUseServer()
        ? serverData$.pipe(
            catchError((error: Error) => {
              this._serverStatus.markUnreachable();
              console.warn(
                'Loan API unavailable; using local data.',
                error.message,
              );
              return localData$;
            }),
          )
        : localData$.pipe(
            catchError(() =>
              serverData$.pipe(
                catchError((error: unknown) => {
                  this._serverStatus.markUnreachable();
                  return throwError(() => error);
                }),
              ),
            ),
          ),
    );

    return source$.pipe(
      map((dtos) => dtos.map((dto) => new RepaymentSchedule(dto))),
    );
  }

  private getRepaymentScheduleDtos(): Observable<RepaymentScheduleDto[]> {
    return this._httpClient
      .get<EncryptedData>('assets/data/loan-data.txt')
      .pipe(
        mergeMap((encrypted) =>
          from(
            this._encryptionService.decode<RepaymentScheduleDto>(
              encrypted,
              LoanEncryptionKeyBase64,
            ),
          ),
        ),
      );
  }
}
