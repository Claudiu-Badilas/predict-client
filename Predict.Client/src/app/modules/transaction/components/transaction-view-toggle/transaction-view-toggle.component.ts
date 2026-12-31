import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type TransactionView = 'overview' | 'detailed';

@Component({
  selector: 'p-transaction-view-toggle',
  imports: [RouterLink],
  templateUrl: './transaction-view-toggle.component.html',
  styleUrl: './transaction-view-toggle.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionViewToggleComponent {
  readonly activeView = input.required<TransactionView>();
}
