import { ModuleInsightsTriggerComponent } from 'src/app/shared/components/module-insights-trigger/module-insights-trigger.component';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  signal,
} from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TransactionViewToggleComponent } from './components/transaction-view-toggle/transaction-view-toggle.component';

import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';

import { TransactionsStore } from 'src/app/modules/transaction/stores/transactions.store';
import { ReceiptsStore } from 'src/app/modules/receipts/stores/receipts.store';
import { TransactionsSettingsComponent } from './components/transaction-settings/transaction-settings.component';
import { MostCommonTransactionComponent } from './components/most-common-transaction/most-common-transaction.component';
import { TransactionInsightsComponent } from './components/transaction-insights/transaction-insights.component';

@Component({
  selector: 'p-transaction',
  imports: [
    ModuleInsightsTriggerComponent,
    CommonModule,
    TransactionViewToggleComponent,
    TopBarComponent,
    MostCommonTransactionComponent,
    TransactionInsightsComponent,
  ],
  templateUrl: './transaction.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./transaction.component.scss'],
})
export class TransactionComponent {
  private readonly transactionsStore = inject(TransactionsStore);
  private readonly receiptsStore = inject(ReceiptsStore);
  startDate = this.transactionsStore.startDate;
  endDate = this.transactionsStore.endDate;
  viewMode = this.transactionsStore.viewMode;
  transactions = this.transactionsStore.transactions;
  receipts = this.receiptsStore.receipts;
  economii = this.transactionsStore.economii;
  selectedAccount = signal('');
  accountOptions = computed(() => {
    const accounts = new Set<string>([
      ...this.transactions().map(
        (transaction) =>
          transaction.account?.trim().toLocaleLowerCase() || 'main',
      ),
      ...this.economii().map(
        (transaction) =>
          transaction.account?.trim().toLocaleLowerCase() || 'economii',
      ),
    ]);
    return Array.from(accounts).sort((first, second) => {
      if (first === 'main') return -1;
      if (second === 'main') return 1;
      if (first === 'economii') return -1;
      if (second === 'economii') return 1;
      return first.localeCompare(second);
    });
  });
  activeAccount = computed(() => {
    const selected = this.selectedAccount();
    if (selected && this.accountOptions().includes(selected)) return selected;
    return this.accountOptions()[0] ?? 'main';
  });
  showEconomiiInsights = computed(() => this.activeAccount() === 'economii');
  insightTransactions = computed(() =>
    this.activeAccount() === 'economii'
      ? []
      : this.transactions().filter(
          (transaction) =>
            (transaction.account?.trim().toLocaleLowerCase() || 'main') ===
            this.activeAccount(),
        ),
  );
  insightEconomii = computed(() =>
    this.activeAccount() === 'economii'
      ? this.economii().filter(
          (transaction) =>
            (transaction.account?.trim().toLocaleLowerCase() || 'economii') ===
            this.activeAccount(),
        )
      : [],
  );
  private readonly modalService = inject(NgbModal);

  constructor() {
    this.transactionsStore.loadTransactions();
    this.receiptsStore.loadReceipts();
  }

  openStorageSettings(): void {
    this.modalService.open(TransactionsSettingsComponent, {
      centered: true,
      size: 'lg',
      scrollable: true,
    });
  }

  handleRangeChange(value: any) {
    this.transactionsStore.setDateRange(value.startDate, value.endDate);
  }

  onViewModeChange(viewMode: 'all' | 'monthly' | 'yearly') {
    this.transactionsStore.setViewMode(viewMode);
  }

  setInsightsDataset(account: string): void {
    this.selectedAccount.set(account.toLocaleLowerCase());
  }
}
