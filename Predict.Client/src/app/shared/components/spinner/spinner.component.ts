import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LayoutStore } from 'src/app/store/layout.store';

@Component({
  selector: 'p-spinner',
  imports: [CommonModule],
  templateUrl: './spinner.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./spinner.component.scss'],
})
export class SpinnerComponent {
  private readonly layoutStore = inject(LayoutStore);
  readonly isVisible = this.layoutStore.loading;
}
