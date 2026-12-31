import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type ReceiptView = 'overview' | 'detailed';

@Component({
  selector: 'p-receipt-view-toggle',
  imports: [RouterLink],
  templateUrl: './receipt-view-toggle.component.html',
  styleUrl: './receipt-view-toggle.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReceiptViewToggleComponent {
  readonly activeView = input.required<ReceiptView>();
}
