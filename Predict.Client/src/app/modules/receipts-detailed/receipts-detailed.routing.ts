import { Routes } from '@angular/router';

export const receiptsDetailedRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./receipts-detailed.component').then(
        (m) => m.ReceiptsDetailedComponent,
      ),
    title: 'Receipt details',
  },
];
