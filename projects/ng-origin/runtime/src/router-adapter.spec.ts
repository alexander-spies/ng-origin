import type { ActivatedRouteSnapshot } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { toRouteNode } from './router-adapter';

describe('toRouteNode', () => {
  it('maps outlet, route path, component and children', () => {
    class ItemsPage {}
    class HelpPanel {}
    // Shaped like an `ActivatedRouteSnapshot`, with fields the adapter must leave out.
    const snapshot = {
      outlet: 'primary',
      routeConfig: null,
      component: null,
      params: {},
      children: [
        {
          outlet: 'primary',
          routeConfig: { path: 'items/:itemId', title: 'Items' },
          component: ItemsPage,
          params: { itemId: '42' },
          children: [],
        },
        { outlet: 'help', routeConfig: { path: 'help' }, component: HelpPanel, params: {}, children: [] },
      ],
    };

    expect(toRouteNode(snapshot as unknown as ActivatedRouteSnapshot)).toEqual({
      outlet: 'primary',
      routeConfig: null,
      component: null,
      children: [
        { outlet: 'primary', routeConfig: { path: 'items/:itemId' }, component: ItemsPage, children: [] },
        { outlet: 'help', routeConfig: { path: 'help' }, component: HelpPanel, children: [] },
      ],
    });
  });
});
