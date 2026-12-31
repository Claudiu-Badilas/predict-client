import { Routes } from '@angular/router';

export const transactionDetailedRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./transaction-detailed.component').then(
        (m) => m.TransactionDetailedComponent,
      ),
    title: 'Transaction details',
  },
];
