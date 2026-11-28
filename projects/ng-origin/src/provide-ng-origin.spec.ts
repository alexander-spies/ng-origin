import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NgOriginConfig } from 'ng-origin/runtime';
import { testInjector } from '../testing/injector';
import { provideNgOrigin } from './provide-ng-origin';

// One `start` for every evaluation of the mocked runtime, also after `vi.resetModules()`.
const { start } = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock('ng-origin/runtime', () => ({ start }));

const cfg: NgOriginConfig = { modifier: 'ctrl-shift' };

afterEach(() => {
  localStorage.clear();
  start.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ng-origin entry points', () => {
  it('import has no side effects', async () => {
    vi.resetModules();
    const windowListener = vi.spyOn(window, 'addEventListener');
    const documentListener = vi.spyOn(document, 'addEventListener');
    const keys = Object.keys(window);
    const html = document.documentElement.outerHTML;

    await import('ng-origin');
    await import('ng-origin/ngx-translate');

    expect(windowListener).not.toHaveBeenCalled();
    expect(documentListener).not.toHaveBeenCalled();
    expect(Object.keys(window)).toEqual(keys);
    expect(document.documentElement.outerHTML).toBe(html);
  });
});

describe('provideNgOrigin', () => {
  it('starts when the switch is absent', async () => {
    const injector = testInjector([provideNgOrigin(cfg)]);
    await vi.dynamicImportSettled();

    expect(start).toHaveBeenCalledExactlyOnceWith(cfg, injector);
  });

  it('starts with no config', async () => {
    const injector = testInjector([provideNgOrigin()]);
    await vi.dynamicImportSettled();

    expect(start).toHaveBeenCalledExactlyOnceWith(undefined, injector);
  });

  it('stays off with ng-origin=off', async () => {
    localStorage.setItem('ng-origin', 'off');
    testInjector([provideNgOrigin(cfg)]);
    await vi.dynamicImportSettled();

    expect(start).not.toHaveBeenCalled();
  });

  it('starts when localStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const injector = testInjector([provideNgOrigin(cfg)]);
    await vi.dynamicImportSettled();

    expect(start).toHaveBeenCalledExactlyOnceWith(cfg, injector);
  });

  it('does nothing with dev mode off', async () => {
    vi.stubGlobal('ngDevMode', false);
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    testInjector([provideNgOrigin(cfg)]);
    await vi.dynamicImportSettled();

    expect(start).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();
  });

  it('does not start when the injector is destroyed before the runtime loads', async () => {
    const injector = testInjector([provideNgOrigin(cfg)]);
    injector.destroy();
    await vi.dynamicImportSettled();

    expect(start).not.toHaveBeenCalled();
  });

  it('logs one error when start throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('broken');
    start.mockImplementation(() => {
      throw failure;
    });
    testInjector([provideNgOrigin(cfg)]);
    await vi.dynamicImportSettled();

    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: failed to start', failure);
  });

  it('logs one error when the runtime fails to load', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.doMock('ng-origin/runtime', () => {
      throw new Error('chunk missing');
    });
    try {
      testInjector([provideNgOrigin(cfg)]);
      await vi.dynamicImportSettled();
    } finally {
      vi.doMock('ng-origin/runtime', () => ({ start }));
    }

    expect(start).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: failed to start', expect.any(Error));
  });
});
