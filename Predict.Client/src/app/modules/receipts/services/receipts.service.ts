import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  catchError,
  defer,
  from,
  map,
  mergeMap,
  Observable,
  tap,
  throwError,
} from 'rxjs';
import {
  EncryptedData,
  EncryptionService,
} from 'src/app/core/services/encryption.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { LoanEncryptionKeyBase64 } from '../../loan/services/loan.service';
import { ReceiptDomain } from '../models/receipts-domain.model';
import { ReceiptDto } from '../models/receipts-dto.model';

@Injectable({ providedIn: 'root' })
export class ReceiptsService {
  constructor(
    private readonly _httpClient: HttpClient,
    private readonly _encryptionService: EncryptionService,
    private readonly _serverStatus: ServerStatusService,
    private readonly _apiConfig: ApiConfigService,
  ) {}

  getReceipts(startDate: Date, endDate: Date): Observable<ReceiptDomain[]> {
    const localData$ = this.getReceiptDtos();
    const endpoint = this._apiConfig.endpoint('receipts');
    const serverData$ = endpoint
      ? this._httpClient
          .get<ReceiptDto[]>(
            `${endpoint}?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`,
          )
          .pipe(tap(() => this._serverStatus.markReachable()))
      : throwError(
          () => new Error('Set the Predict API URL in Settings first.'),
        );
    const source$ = defer(() =>
      this._serverStatus.shouldUseServer()
        ? serverData$.pipe(
            catchError((error: Error) => {
              this._serverStatus.markUnreachable();
              console.warn(
                'Receipts API unavailable; using local data.',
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
      map((dtos) => dtos.map((dto) => new ReceiptDomain(dto))),
    );
  }

  private getReceiptDtos(): Observable<ReceiptDto[]> {
    return this._httpClient
      .get<EncryptedData>('assets/data/receipts-data.txt')
      .pipe(
        mergeMap((encrypted) =>
          from(
            this._encryptionService.decode<ReceiptDto>(
              encrypted,
              LoanEncryptionKeyBase64,
            ),
          ),
        ),
      );
  }
}
