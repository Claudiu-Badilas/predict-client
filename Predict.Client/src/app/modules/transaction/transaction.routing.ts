import { Routes } from '@angular/router';
import { TransactionComponent } from './transaction.component';

export const transactionRoutes: Routes = [
  {
    path: 'detailed',
    loadChildren: () =>
      import('../transaction-detailed/transaction-detailed.routing').then(
        (m) => m.transactionDetailedRoutes,
      ),
  },
  { path: '', component: TransactionComponent, pathMatch: 'full' },
];
