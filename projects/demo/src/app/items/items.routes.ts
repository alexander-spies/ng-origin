import { Routes } from '@angular/router';

import { ItemDetailsPage } from './item-details-page';

export const ITEMS_ROUTES: Routes = [
  {
    path: '',
    children: [{ path: ':itemId/details/:tab', component: ItemDetailsPage }],
  },
];
