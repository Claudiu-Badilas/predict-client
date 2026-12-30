import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { ReceiptDomain } from '../../models/receipts-domain.model';

@Component({
  selector: 'p-receipt-details-modal',
  imports: [CommonModule, NumberFormatPipe],
  templateUrl: './receipt-details-modal.component.html',
  styleUrl: './receipt-details-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptDetailsModalComponent {
  readonly activeModal = inject(NgbActiveModal);
  receipt!: ReceiptDomain;
  allowProductSelection = false;

  selectProduct(name: string): void {
    this.activeModal.close({ productName: name });
  }

  receiptTotal(): number {
    if (this.receipt.totalPrice !== null) return this.receipt.totalPrice;
    return this.receipt.products.reduce(
      (total, product) =>
        total + (product.price ?? 0) * (product.quantity ?? 0),
      0,
    );
  }
}
