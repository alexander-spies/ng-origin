import { Routes } from '@angular/router';
import { DashboardPage } from './dashboard/dashboard-page';

export const routes: Routes = [
  { path: 'dashboard', component: DashboardPage },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
];
