import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { TransactionDomain } from '../../models/transactions.model';

@Component({
  selector: 'p-transaction-details-modal',
  imports: [CommonModule, NumberFormatPipe],
  templateUrl: './transaction-details-modal.component.html',
  styleUrl: './transaction-details-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionDetailsModalComponent {
  readonly activeModal = inject(NgbActiveModal);
  transaction!: TransactionDomain;

  merchantName(): string {
    return (
      this.transaction.serviceProvider?.trim() ||
      this.transaction.merchantName?.trim() ||
      this.transaction.provider?.trim() ||
      'Transaction'
    );
  }
}
