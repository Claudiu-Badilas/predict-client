import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type LoanView = 'overview' | 'detailed';

@Component({
  selector: 'p-loan-view-toggle',
  imports: [RouterLink],
  templateUrl: './loan-view-toggle.component.html',
  styleUrl: './loan-view-toggle.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoanViewToggleComponent {
  readonly activeView = input.required<LoanView>();
}
