import { inject, InjectionToken, type Provider } from '@angular/core';
import { Router, ROUTES } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testInjector } from '../../testing/injector';
import { type NgOriginGlobal, start } from './start';

// The router package ships partially compiled and needs the JIT compiler to load, so the tests replace its two
// tokens. `start` only uses them as DI tokens.
vi.mock('@angular/router', async () => {
  const { InjectionToken } = await import('@angular/core');
  return { ROUTES: new InjectionToken('ROUTES'), Router: class Router {} };
});

type TestWindow = Window & { ngOrigin?: NgOriginGlobal; ng?: unknown };

function testWindow(): TestWindow {
  return window as TestWindow;
}

/** Starts the runtime and returns `window.ngOrigin`. */
function started(config: unknown, providers: Provider[] = []): NgOriginGlobal {
  start(config, testInjector(providers));
  const global = testWindow().ngOrigin;
  if (global === undefined) {
    throw new Error('window.ngOrigin is not defined');
  }
  return global;
}

function button(text = 'Save'): HTMLButtonElement {
  const el = document.createElement('button');
  el.textContent = text;
  document.body.append(el);
  return el;
}

function line(block: string, label: string): string | undefined {
  return block.split('\n').find((l) => l.startsWith(`${label}: `));
}

afterEach(() => {
  delete testWindow().ngOrigin;
  delete testWindow().ng;
  document.body.replaceChildren();
  history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('start', () => {
  it('logs one error and does not start on a bad config', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    start({ modifier: 'meta' }, testInjector([]));

    expect(error).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('modifier'));
    expect(testWindow().ngOrigin).toBeUndefined();
  });

  it('exposes last and describe', () => {
    const ngOrigin = started(undefined);
    expect(ngOrigin.last).toBeNull();

    expect(ngOrigin.describe(button())).toContain('Element: <button> "Save"');
    expect(ngOrigin.last).toBeNull();
  });

  it('throws a TypeError when describe gets no element', () => {
    const ngOrigin = started(undefined);

    expect(() => ngOrigin.describe(null as never)).toThrow(new TypeError('ngOrigin.describe expects an Element'));
    expect(() => ngOrigin.describe(document.createTextNode('Save') as never)).toThrow(TypeError);
  });

  it('reads the viewport size at describe time', () => {
    const ngOrigin = started({ breakpoints: { md: 768, lg: 1280 } });
    vi.stubGlobal('innerWidth', 1440);
    vi.stubGlobal('innerHeight', 900);

    expect(line(ngOrigin.describe(button()), 'Context')).toBe('Context: viewport=1440×900 (lg)');
  });

  it('context sees state changes', () => {
    const LANG = new InjectionToken<{ lang: string }>('LANG');
    const language = { lang: 'de' };
    const ngOrigin = started({ context: () => ({ lang: inject(LANG).lang }) }, [{ provide: LANG, useValue: language }]);
    const el = button();

    expect(line(ngOrigin.describe(el), 'Context')).toContain('lang=de');
    language.lang = 'en';
    expect(line(ngOrigin.describe(el), 'Context')).toContain('lang=en');
  });

  it('logs failing context with its stack', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ngOrigin = started({
      context: () => {
        throw new Error('no user');
      },
    });

    const block = ngOrigin.describe(button());

    expect(line(block, 'Context')).toContain('(failed: no user)');
    expect(error).toHaveBeenCalledOnce();
    const logged: unknown = error.mock.calls[0][1];
    expect(logged).toBeInstanceOf(Error);
    expect((logged as Error).stack).toContain('no user');
  });

  it('no Router without ROUTES', () => {
    history.replaceState(null, '', '/items/7?tab=notes');
    const router = vi.fn(() => ({ url: '/from-router' }));
    const ngOrigin = started(undefined, [{ provide: Router, useFactory: router }]);

    expect(line(ngOrigin.describe(button()), 'Page')).toBe('Page: /items/7?tab=notes');
    expect(router).not.toHaveBeenCalled();
  });

  it('uses the router with ROUTES', () => {
    class ItemPage {}
    const root = {
      outlet: 'primary',
      routeConfig: null,
      component: null,
      children: [{ outlet: 'primary', routeConfig: { path: 'items/:itemId' }, component: ItemPage, children: [] }],
    };
    const router = { url: '/items/1', routerState: { snapshot: { root } } };
    const ngOrigin = started(undefined, [
      { provide: ROUTES, multi: true, useValue: [] },
      { provide: Router, useValue: router },
    ]);

    expect(line(ngOrigin.describe(button()), 'Page')).toBe('Page: /items/1 · route items/:itemId → ItemPage');
  });

  it('falls back to the URL when the router cannot be read', () => {
    history.replaceState(null, '', '/items/7');
    const router = {
      url: '/items/1',
      get routerState(): never {
        throw new Error('navigation in progress');
      },
    };
    const ngOrigin = started(undefined, [
      { provide: ROUTES, multi: true, useValue: [] },
      { provide: Router, useValue: router },
    ]);

    expect(line(ngOrigin.describe(button()), 'Page')).toBe('Page: /items/7');
  });

  it('reads window.ng when it is published after start', () => {
    class Widget {
      static ɵcmp = {
        selectors: [['demo-widget']],
        debugInfo: { className: 'Widget', filePath: 'src/app/widget.ts', lineNumber: 3 },
      };
    }
    const host = document.createElement('demo-widget');
    const save = button();
    host.append(save);
    document.body.append(host);
    const widget = new Widget();
    const ngOrigin = started(undefined);

    expect(line(ngOrigin.describe(save), 'Declared in')).toBeUndefined();
    testWindow().ng = {
      getComponent: (el: Element) => (el === host ? widget : null),
      getOwningComponent: (target: unknown) => (target === save ? widget : null),
      getHostElement: (instance: object) => (instance === widget ? host : null),
      getDirectiveMetadata: () => ({ inputs: {} }),
    };
    expect(line(ngOrigin.describe(save), 'Declared in')).toBe('Declared in: Widget (src/app/widget.ts:3)');
  });

  it('does not start twice', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const first = started(undefined);

    start({ modifier: 'ctrl-shift' }, testInjector([]));

    expect(warn).toHaveBeenCalledOnce();
    expect(testWindow().ngOrigin).toBe(first);
  });
});
