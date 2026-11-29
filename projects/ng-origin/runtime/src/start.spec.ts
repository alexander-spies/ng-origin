import { type EnvironmentInjector, inject, InjectionToken, NgZone, type Provider } from '@angular/core';
import { Router, ROUTES } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testInjector } from '../../testing/injector';
import { type NgOriginGlobal, start } from './start';

// One fake overlay for every `createOverlay` call.
const { overlay } = vi.hoisted(() => ({
  overlay: { showOutline: vi.fn(), hideOutline: vi.fn(), showToast: vi.fn(), destroy: vi.fn() },
}));
vi.mock('./overlay/overlay', () => ({ createOverlay: vi.fn(() => overlay) }));

type TestWindow = Window & { ngOrigin?: NgOriginGlobal; ng?: unknown };

function testWindow(): TestWindow {
  return window as TestWindow;
}

// Every injector is destroyed after its test, so that no picker listener outlives the test that started it.
const injectors: EnvironmentInjector[] = [];

function appInjector(providers: Provider[] = []): EnvironmentInjector {
  const injector = testInjector(providers);
  injectors.push(injector);
  return injector;
}

/** Starts the runtime and returns `window.ngOrigin`. */
function started(config: unknown, providers: Provider[] = []): NgOriginGlobal {
  start(config, appInjector(providers));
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

/** An Alt (`shiftKey` for the append gesture) primary-button `pointerdown`, the start of a pick. */
function pickEvent(init: MouseEventInit = {}): MouseEvent {
  return new MouseEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    button: 0,
    altKey: true,
    ...init,
  });
}

function stubClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
}

/** Waits until the copy and its toast have run. */
async function settled(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A `window.ng` under which `save` is declared in the template of `Widget`, hosted by `<demo-widget>`. */
function publishWidget(save: Element): void {
  class Widget {
    static ɵcmp = {
      selectors: [['demo-widget']],
      debugInfo: { className: 'Widget', filePath: 'src/app/widget.ts', lineNumber: 3 },
    };
  }
  const host = document.createElement('demo-widget');
  host.append(save);
  document.body.append(host);
  const widget = new Widget();
  testWindow().ng = {
    getComponent: (el: Element) => (el === host ? widget : null),
    getOwningComponent: (target: unknown) => (target === save ? widget : null),
    getHostElement: (instance: object) => (instance === widget ? host : null),
    getDirectiveMetadata: () => ({ inputs: {} }),
  };
}

// The JIT compiler (test setup) publishes `window.ng`; tests that replace it get the original back.
const originalNg = testWindow().ng;

afterEach(() => {
  for (const injector of injectors.splice(0)) {
    if (!injector.destroyed) {
      injector.destroy();
    }
  }
  delete testWindow().ngOrigin;
  delete (navigator as unknown as Record<string, unknown>)['clipboard'];
  delete (document as unknown as Record<string, unknown>)['execCommand'];
  testWindow().ng = originalNg;
  document.body.replaceChildren();
  history.replaceState(null, '', '/');
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('start', () => {
  it('logs one error and does not start on a bad config', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    start({ modifier: 'meta' }, appInjector());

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

  it('freezes window.ngOrigin, and last still follows the picks', async () => {
    // Without a published debug API the pick warns that window.ng is missing.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubClipboard(() => Promise.resolve());
    const ngOrigin = started(undefined);
    const el = button();

    expect(Object.isFrozen(ngOrigin)).toBe(true);
    expect(() => {
      (ngOrigin as { describe: unknown }).describe = () => '';
    }).toThrow(TypeError);

    el.dispatchEvent(pickEvent());
    await settled();

    expect(ngOrigin.last).toBe(ngOrigin.describe(el));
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

  it('falls back to the URL and warns once when the router cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    history.replaceState(null, '', '/items/7');
    // An unexpected snapshot shape: the root is missing.
    const router = { url: '/items/1', routerState: { snapshot: { root: null } } };
    const ngOrigin = started(undefined, [
      { provide: ROUTES, multi: true, useValue: [] },
      { provide: Router, useValue: router },
    ]);
    const el = button();

    const failed = /^Page: \/items\/7 · route \(failed: .+\)$/;
    expect(line(ngOrigin.describe(el), 'Page')).toMatch(failed);
    expect(line(ngOrigin.describe(el), 'Page')).toMatch(failed);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith('ng-origin: could not read the router state', expect.any(TypeError));
  });

  it('names the router failure in the Page line', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    history.replaceState(null, '', '/items/7?tab=notes');
    const router = {
      url: '/items/1',
      get routerState(): never {
        throw new Error('router state gone');
      },
    };
    const ngOrigin = started(undefined, [
      { provide: ROUTES, multi: true, useValue: [] },
      { provide: Router, useValue: router },
    ]);

    expect(line(ngOrigin.describe(button()), 'Page')).toBe(
      'Page: /items/7?tab=notes · route (failed: router state gone)',
    );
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

  it('warns once when window.ng is not available at a pick, not at hover or describe', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubClipboard(() => Promise.resolve());
    testWindow().ng = undefined;
    const ngOrigin = started(undefined);
    const el = button();

    ngOrigin.describe(el);
    el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, composed: true, altKey: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Alt', altKey: true }));
    expect(overlay.showOutline).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();

    el.dispatchEvent(pickEvent());
    el.dispatchEvent(pickEvent());
    await settled();

    expect(warn).toHaveBeenCalledExactlyOnceWith('ng-origin: window.ng not available; blocks have no component data');
  });

  it('does not warn about window.ng when it is available', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubClipboard(() => Promise.resolve());
    const save = button();
    publishWidget(save);
    started(undefined);

    save.dispatchEvent(pickEvent());
    await settled();

    expect(warn).not.toHaveBeenCalled();
  });

  it('does not start twice', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const first = started(undefined);

    start({ modifier: 'ctrl-shift' }, appInjector());

    expect(warn).toHaveBeenCalledOnce();
    expect(testWindow().ngOrigin).toBe(first);
  });

  it('removes window.ngOrigin when the injector is destroyed', () => {
    const injector = appInjector();
    start(undefined, injector);
    expect(testWindow().ngOrigin).toBeDefined();

    injector.destroy();

    expect(Object.hasOwn(window, 'ngOrigin')).toBe(false);
  });

  it('keeps a window.ngOrigin that is not its own when the injector is destroyed', () => {
    const injector = appInjector();
    start(undefined, injector);
    const other = { last: null, describe: () => '' };
    Object.defineProperty(window, 'ngOrigin', { configurable: true, value: other });

    injector.destroy();

    expect(testWindow().ngOrigin).toBe(other);
  });

  it('a second start that was refused does not tear down the first', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const first = started(undefined);
    const second = appInjector();
    start(undefined, second);

    second.destroy();

    expect(testWindow().ngOrigin).toBe(first);
  });

  it('logs a failing teardown step and still runs the others', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('destroy failed');
    overlay.destroy.mockImplementationOnce(() => {
      throw failure;
    });
    const injector = appInjector();
    start(undefined, injector);

    expect(() => injector.destroy()).not.toThrow();

    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: teardown failed', failure);
    expect(testWindow().ngOrigin).toBeUndefined();
  });

  it('removes the picker and the overlay when the injector is destroyed', () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const injector = appInjector();
    start(undefined, injector);
    const el = button();

    injector.destroy();
    const down = pickEvent();
    el.dispatchEvent(down);

    expect(overlay.destroy).toHaveBeenCalledOnce();
    expect(down.defaultPrevented).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('registers the picker outside the Angular zone', () => {
    const runOutsideAngular = vi.fn((fn: () => unknown) => fn());
    started(undefined, [{ provide: NgZone, useValue: { runOutsideAngular } }]);

    expect(runOutsideAngular).toHaveBeenCalledOnce();
  });

  it('labels the outline with the component names', () => {
    const save = button();
    publishWidget(save);
    started(undefined);

    save.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, composed: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Alt', altKey: true }));

    expect(overlay.showOutline).toHaveBeenCalledExactlyOnceWith(save, 'button in Widget');
  });
});

describe('pick', () => {
  beforeEach(() => {
    // Most of these picks run without a published debug API and warn that window.ng is missing.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('copies on pick', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const ngOrigin = started(undefined);
    const el = button();
    const block = ngOrigin.describe(el);

    el.dispatchEvent(pickEvent());
    // Stored before the copy finishes.
    expect(ngOrigin.last).toBe(block);
    await settled();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(block);
    expect(ngOrigin.last).toBe(block);
    expect(overlay.showToast).toHaveBeenCalledExactlyOnceWith('ng-origin: copied');
  });

  it('appends with separator', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const ngOrigin = started(undefined);
    const a = button('Save');
    const b = button('Cancel');

    a.dispatchEvent(pickEvent());
    await settled();
    b.dispatchEvent(pickEvent({ shiftKey: true }));
    await settled();

    const joined = ngOrigin.describe(a) + '\n---\n' + ngOrigin.describe(b);
    expect(ngOrigin.last).toBe(joined);
    expect(writeText).toHaveBeenLastCalledWith(joined);
    expect(overlay.showToast).toHaveBeenLastCalledWith('ng-origin: appended');
  });

  it('append as first action copies only that block', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const ngOrigin = started(undefined);
    const el = button();

    el.dispatchEvent(pickEvent({ shiftKey: true }));
    await settled();

    expect(ngOrigin.last).toBe(ngOrigin.describe(el));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(ngOrigin.describe(el));
    expect(overlay.showToast).toHaveBeenCalledExactlyOnceWith('ng-origin: copied');
  });

  it('names the Declared in component in the toast', async () => {
    stubClipboard(() => Promise.resolve());
    const save = button();
    publishWidget(save);
    started(undefined);

    save.dispatchEvent(pickEvent());
    await settled();
    save.dispatchEvent(pickEvent({ shiftKey: true }));
    await settled();

    expect(overlay.showToast.mock.calls).toEqual([['ng-origin: copied Widget'], ['ng-origin: appended Widget']]);
  });

  it('says when copying failed and keeps the block in last', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubClipboard(() => Promise.reject(new Error('denied')));
    document.execCommand = vi.fn(() => false);
    const ngOrigin = started(undefined);
    const el = button();

    el.dispatchEvent(pickEvent());
    await settled();

    expect(overlay.showToast).toHaveBeenCalledExactlyOnceWith('ng-origin: copy failed, see ngOrigin.last');
    expect(ngOrigin.last).toBe(ngOrigin.describe(el));
  });

  it('says that copying failed when the fallback throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const denied = new Error('denied');
    stubClipboard(() => Promise.reject(denied));
    const ngOrigin = started(undefined);
    const el = button();
    // The fallback's temporary text field cannot be added.
    const failure = new Error('append blocked');
    vi.spyOn(document.body, 'append').mockImplementation(() => {
      throw failure;
    });

    el.dispatchEvent(pickEvent());
    await settled();

    expect(warn).toHaveBeenLastCalledWith('ng-origin: copy failed', { clipboardError: denied, fallbackError: failure });
    expect(error).not.toHaveBeenCalled();
    expect(overlay.showToast).toHaveBeenCalledExactlyOnceWith('ng-origin: copy failed, see ngOrigin.last');
    expect(ngOrigin.last).toBe(ngOrigin.describe(el));
  });

  it('logs a toast that cannot be shown', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubClipboard(() => Promise.resolve());
    const failure = new Error('no toast');
    overlay.showToast.mockImplementationOnce(() => {
      throw failure;
    });
    started(undefined);

    button().dispatchEvent(pickEvent());
    await settled();

    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: could not show the toast', failure);
  });

  it('shows no toast once the injector is destroyed', async () => {
    stubClipboard(() => Promise.resolve());
    const injector = appInjector();
    start(undefined, injector);

    button().dispatchEvent(pickEvent());
    injector.destroy();
    await settled();

    expect(overlay.showToast).not.toHaveBeenCalled();
  });

  it('uses the configured modifier', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    started({ modifier: 'ctrl-shift' });
    const el = button();

    const alt = pickEvent();
    el.dispatchEvent(alt);
    el.dispatchEvent(pickEvent({ altKey: false, ctrlKey: true, shiftKey: true }));
    await settled();

    expect(alt.defaultPrevented).toBe(false);
    expect(writeText).toHaveBeenCalledOnce();
  });
});
