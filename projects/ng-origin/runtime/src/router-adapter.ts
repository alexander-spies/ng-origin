import type { ActivatedRouteSnapshot } from '@angular/router';
import type { RouteNode } from './route';

/** Copies the parts of Angular's route snapshot tree that `readRoute` reads. */
export function toRouteNode(snapshot: ActivatedRouteSnapshot): RouteNode {
  const routeConfig = snapshot.routeConfig;
  return {
    outlet: snapshot.outlet,
    routeConfig: routeConfig ? { path: routeConfig.path } : null,
    component: snapshot.component,
    children: snapshot.children.map(toRouteNode),
  };
}
