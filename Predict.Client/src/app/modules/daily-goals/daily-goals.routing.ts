import { Routes } from '@angular/router';
import { DailyGoalsComponent } from './daily-goals.component';
import { PatternManagerComponent } from './pattern-manager.component';

export const dailyGoalsRoutes: Routes = [
  { path: '', component: DailyGoalsComponent, pathMatch: 'full' },
  { path: 'patterns', component: PatternManagerComponent },
];
