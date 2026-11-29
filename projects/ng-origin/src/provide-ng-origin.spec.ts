import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NgOriginConfig } from 'ng-origin/runtime';
import { testInjector } from '../testing/injector';
import { provideNgOrigin } from './provide-ng-origin';

// One `ɵstart` for every evaluation of the mocked runtime, also after `vi.doMock`.
const { start } = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock('ng-origin/runtime', () => ({ ɵstart: start }));

const cfg: NgOriginConfig = { modifier: 'ctrl-shift' };

afterEach(() => {
  localStorage.clear();
  start.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// The import-only test is in entry-points.spec.ts, which imports no ng-origin module statically.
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

  it('does nothing during a server render', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const error = vi.spyOn(console, 'error');
    // jsdom cannot drop `window`; a missing `document` stands for the server.
    vi.stubGlobal('document', undefined);
    try {
      testInjector([provideNgOrigin(cfg)]);
    } finally {
      vi.unstubAllGlobals();
    }
    await vi.dynamicImportSettled();

    expect(start).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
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
      vi.doMock('ng-origin/runtime', () => ({ ɵstart: start }));
    }

    expect(start).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: failed to start', expect.any(Error));
  });
});
