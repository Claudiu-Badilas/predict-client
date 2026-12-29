import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type DashboardIcon =
  | 'wallet'
  | 'income'
  | 'spending'
  | 'receipt'
  | 'loan'
  | 'chart'
  | 'refresh'
  | 'arrow'
  | 'lock'
  | 'calendar'
  | 'savings';

@Component({
  selector: 'p-dashboard-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    @for (path of paths[name()]; track $index) {
      <path [attr.d]="path" />
    }
  </svg>`,
  styles: [
    `
      :host {
        display: inline-flex;
        width: 1.25em;
        height: 1.25em;
        flex: none;
      }
      svg {
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class DashboardIconComponent {
  readonly name = input.required<DashboardIcon>();
  readonly paths: Record<DashboardIcon, string[]> = {
    wallet: [
      'M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a2 2 0 0 0 2-2v-3',
      'M3 6a3 3 0 0 0 3 3h15v7h-5a3 3 0 0 1 0-6h5',
      'M16 13h.01',
    ],
    income: ['M12 19V5', 'm6 11 6-6 6 6'],
    spending: ['M12 5v14', 'm6 13 6 6 6-6'],
    receipt: [
      'M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2z',
      'M9 9h6M9 13h6',
    ],
    loan: ['m3 9 9-6 9 6H3z', 'M5 19h14M3 22h18M7 10v7m5-7v7m5-7v7'],
    chart: ['M4 20h16M7 16v-4m5 4V8m5 8V4'],
    refresh: [
      'M20 7v5h-5M4 17v-5h5',
      'M5 9a8 8 0 0 1 13-3l2 6M4 12l2 6a8 8 0 0 0 13-3',
    ],
    arrow: ['M5 12h14m-6-6 6 6-6 6'],
    lock: ['M6 10h12v11H6z', 'M8 10V7a4 4 0 0 1 8 0v3'],
    calendar: ['M4 6h16v15H4z', 'M8 3v6m8-6v6M4 11h16'],
    savings: [
      'M4 13c0-4 4-7 9-7 2 0 3 0 5 1l3-2v6l-2 2v4h-3l-1-2H9l-1 2H5v-4z',
      'M15 9h.01M9 8h4',
    ],
  };
}
