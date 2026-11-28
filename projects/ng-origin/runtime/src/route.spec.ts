import { describe, expect, it } from 'vitest';
import { readRoute, type RouteNode } from './route';

class ItemDetailsPage {}
class ShellPage {}
class HelpPanel {}

function node(
  path: string | undefined,
  children: RouteNode[] = [],
  component?: unknown,
  outlet = 'primary',
): RouteNode {
  return { outlet, routeConfig: path === undefined ? null : { path }, component, children };
}

describe('readRoute', () => {
  it('lazy child route with params', () => {
    const root = node(undefined, [node('items', [node('', [node(':itemId/details/:tab', [], ItemDetailsPage)])])]);
    const info = readRoute('/items/42/details/notes', root);
    expect(info.pattern).toBe('items/:itemId/details/:tab');
    expect(info.pageType).toBe(ItemDetailsPage);
    expect(info.query).toBe('');
    expect(info.path).toBe('/items/42/details/notes');
  });

  it('all-empty paths give /', () => {
    const root = node(undefined, [node('', [node('', [], ShellPage)])]);
    expect(readRoute('/', root).pattern).toBe('/');
  });

  it('page is the deepest primary route with a component', () => {
    const root = node(undefined, [node('a', [node('b')], ShellPage)]);
    const info = readRoute('/a/b', root);
    expect(info.pageType).toBe(ShellPage);
    expect(info.pattern).toBe('a/b');
  });

  it('named outlet', () => {
    const root = node(undefined, [node('a', [], ShellPage), node('help', [], HelpPanel, 'sidebar')]);
    const info = readRoute('/a', root);
    expect(info.outlets).toEqual([{ name: 'sidebar', type: HelpPanel }]);
    expect(info.pattern).toBe('a');
  });

  it('named outlet uses the deepest component on its primary chain and skips empty ones', () => {
    const root = node(undefined, [
      node('a', [node('x', [], undefined, 'empty')], ShellPage),
      node('p', [node('q', [], HelpPanel)], undefined, 'sidebar'),
    ]);
    expect(readRoute('/a', root).outlets).toEqual([{ name: 'sidebar', type: HelpPanel }]);
  });

  it('query split', () => {
    const info = readRoute('/a?x=1#top', undefined);
    expect(info.path).toBe('/a');
    expect(info.query).toBe('x=1#top');
  });

  it('without router', () => {
    expect(readRoute('/a?b=1', undefined)).toEqual({
      path: '/a',
      query: 'b=1',
      pattern: undefined,
      pageType: undefined,
      outlets: [],
    });
  });
});
