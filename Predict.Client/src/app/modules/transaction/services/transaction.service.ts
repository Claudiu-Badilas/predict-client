import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defer, Observable, of, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { JsDateUtils } from 'src/app/shared/utils/js-date.utils';
import {
  TransactionDomain,
  TransactionResponse,
} from '../models/transactions.model';

export const TransactionService_STORAGE_KEY = 'Transactions_Cache_Dec_2026';

interface TransactionsApiResponse {
  transactions?: TransactionResponse[];
  economii?: TransactionResponse[];
  Transactions?: TransactionResponse[];
  Economii?: TransactionResponse[];
}

export interface TransactionData {
  transactions: TransactionDomain[];
  economii: TransactionDomain[];
}

@Injectable({ providedIn: 'root' })
export class TransactionService {
  constructor(
    private readonly httpClient: HttpClient,
    private readonly localStorage: LocalStorageService,
    private readonly serverStatus: ServerStatusService,
    private readonly apiConfig: ApiConfigService,
  ) {}

  getTransactions(startDate: Date, endDate: Date): Observable<TransactionData> {
    const rangeStart = new Date(startDate);
    rangeStart.setHours(0, 0, 0, 0);
    const rangeEnd = new Date(endDate);
    rangeEnd.setHours(23, 59, 59, 999);
    const cachedData = this.localStorage.getItem<
      TransactionResponse[] | TransactionsApiResponse
    >(TransactionService_STORAGE_KEY);
    const endpoint = this.apiConfig.endpoint('transactions');
    const request$ = endpoint
      ? this.httpClient.get<TransactionResponse[]>(endpoint).pipe(
          tap((data) => {
            this.serverStatus.markReachable();
            this.localStorage.setItem(TransactionService_STORAGE_KEY, data);
          }),
        )
      : throwError(
          () => new Error('Set the Predict API URL in Settings first.'),
        );
    const source$: Observable<TransactionsApiResponse | TransactionResponse[]> =
      defer(() => {
        if (this.apiConfig.useLocalData()) return of(cachedData ?? []);
        if (this.serverStatus.shouldUseServer()) {
          return request$.pipe(
            catchError((error: unknown) => {
              this.serverStatus.markUnreachable();
              return cachedData ? of(cachedData) : throwError(() => error);
            }),
          );
        }

        if (cachedData) return of(cachedData);

        return request$.pipe(
          catchError((error: unknown) => {
            this.serverStatus.markUnreachable();
            return throwError(() => error);
          }),
        );
      });

    return source$.pipe(
      map((data) => {
        return this.groupByAccount(data);
      }),
      map((response: TransactionsApiResponse) => {
        const transactions = response.transactions ?? [];
        const economii = response.economii ?? [];
        return {
          transactions: this.filterByDate(transactions, rangeStart, rangeEnd),
          economii: this.filterByDate(economii, rangeStart, rangeEnd),
        };
      }),
    );
  }

  private groupByAccount(
    data: TransactionsApiResponse | TransactionResponse[],
  ): TransactionsApiResponse {
    if (Array.isArray(data)) {
      return {
        transactions: data.filter(
          (transaction) => !this.isEconomii(transaction),
        ),
        economii: data.filter((transaction) => this.isEconomii(transaction)),
      };
    }

    const mainTransactions = data.transactions ?? data.Transactions ?? [];
    const economiiTransactions = data.economii ?? data.Economii ?? [];
    const allTransactions = [
      ...mainTransactions.map((transaction) => ({
        ...transaction,
        account: transaction.account || 'main',
      })),
      ...economiiTransactions.map((transaction) => ({
        ...transaction,
        account: transaction.account || 'economii',
      })),
    ];

    return {
      transactions: allTransactions.filter(
        (transaction) => !this.isEconomii(transaction),
      ),
      economii: allTransactions.filter((transaction) =>
        this.isEconomii(transaction),
      ),
    };
  }

  private isEconomii(transaction: TransactionResponse): boolean {
    return transaction.account?.trim().toLocaleLowerCase() === 'economii';
  }

  private filterByDate(
    dtos: TransactionResponse[],
    rangeStart: Date,
    rangeEnd: Date,
  ): TransactionDomain[] {
    return this.convertToModels(dtos).filter((transaction) => {
      const transactionDate =
        transaction.completionDate ?? transaction.registrationDate;
      return (
        JsDateUtils.isValidDate(transactionDate) &&
        transactionDate >= rangeStart &&
        transactionDate <= rangeEnd
      );
    });
  }

  private convertToModels(dtos: TransactionResponse[]): TransactionDomain[] {
    return dtos.map((dto) => new TransactionDomain(dto));
  }
}
