import { Routes } from '@angular/router';

import { HelpPanel } from './help/help-panel';
import { HomePage } from './home/home-page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'items', loadChildren: () => import('./items/items.routes').then((m) => m.ITEMS_ROUTES) },
  { path: 'help', outlet: 'sidebar', component: HelpPanel },
];
