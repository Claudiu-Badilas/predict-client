import { Routes } from '@angular/router';
import { DailyGoalsComponent } from './daily-goals.component';

export const dailyGoalsRoutes: Routes = [
  { path: '', component: DailyGoalsComponent, pathMatch: 'full' },
];
