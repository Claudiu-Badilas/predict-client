import { Routes } from '@angular/router';
import { ReceiptsComponent } from './receipts.component';

export const receiptsRoutes: Routes = [
  {
    path: 'detailed',
    loadChildren: () =>
      import('../receipts-detailed/receipts-detailed.routing').then(
        (m) => m.receiptsDetailedRoutes,
      ),
  },
  {
    path: '',
    component: ReceiptsComponent,
  },
];
