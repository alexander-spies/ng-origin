import { signal } from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNgFacade } from './ng-facade';

function winWith(ng: Record<string, unknown>): Window {
  return { ng } as unknown as Window;
}

function fullNg(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    getComponent: () => null,
    getOwningComponent: () => null,
    getHostElement: () => null,
    getDirectiveMetadata: () => null,
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createNgFacade', () => {
  it('returns undefined without window.ng or with a function missing', () => {
    expect(createNgFacade({} as unknown as Window)).toBeUndefined();
    const partial = fullNg();
    delete partial['getHostElement'];
    expect(createNgFacade(winWith(partial))).toBeUndefined();
  });

  it('maps binding names to property values', () => {
    const instance = { href: '/x' };
    const facade = createNgFacade(winWith(fullNg({ getDirectiveMetadata: () => ({ inputs: { link: 'href' } }) })));
    expect(facade?.getInputs(instance)).toEqual({ link: '/x' });
  });

  it('unwraps signal inputs', () => {
    const instance = { label: signal('Save') };
    const facade = createNgFacade(winWith(fullNg({ getDirectiveMetadata: () => ({ inputs: { label: 'label' } }) })));
    expect(facade?.getInputs(instance)).toEqual({ label: 'Save' });
  });

  it('skips inputs whose read throws', () => {
    const instance = {
      get bad(): string {
        throw new Error('boom');
      },
      ok: 1,
    };
    const facade = createNgFacade(
      winWith(fullNg({ getDirectiveMetadata: () => ({ inputs: { bad: 'bad', ok: 'ok' } }) })),
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(facade?.getInputs(instance)).toEqual({ ok: 1 });
    // A required input read before it is set (NG0950) throws too: that is expected and stays quiet.
    expect(warn).not.toHaveBeenCalled();
  });

  it('tolerates malformed metadata', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const nullMeta = createNgFacade(winWith(fullNg({ getDirectiveMetadata: () => null })));
    expect(nullMeta?.getInputs({})).toEqual({});
    const badInputs = createNgFacade(winWith(fullNg({ getDirectiveMetadata: () => ({ inputs: 'x' }) })));
    expect(badInputs?.getInputs({})).toEqual({});
    const throwing = createNgFacade(
      winWith(
        fullNg({
          getDirectiveMetadata: () => {
            throw new Error('no');
          },
        }),
      ),
    );
    expect(throwing?.getInputs({})).toEqual({});
    expect(warn).toHaveBeenCalledOnce();
  });

  it('describeType without ɵcmp has undefined selectors', () => {
    const facade = createNgFacade(winWith(fullNg()));
    expect(facade?.describeType(class {})).toEqual({ selectors: undefined });
  });

  it('describeType passes debugInfo through', () => {
    const facade = createNgFacade(winWith(fullNg()));
    const type = Object.assign(class {}, {
      ɵcmp: {
        selectors: [['demo-w']],
        debugInfo: { className: 'Widget', filePath: 'src/w.ts', lineNumber: 3 },
      },
    });
    expect(facade?.describeType(type)).toEqual({
      selectors: [['demo-w']],
      debugInfo: { className: 'Widget', filePath: 'src/w.ts', lineNumber: 3 },
    });
  });

  it('describeType omits debugInfo when className is not a string', () => {
    const facade = createNgFacade(winWith(fullNg()));
    const type = Object.assign(class {}, { ɵcmp: { debugInfo: { className: 5 } } });
    expect(facade?.describeType(type).debugInfo).toBeUndefined();
  });

  it('describeType drops invalid filePath and lineNumber', () => {
    const facade = createNgFacade(winWith(fullNg()));
    const type = Object.assign(class {}, {
      ɵcmp: { debugInfo: { className: 'W', filePath: 1, lineNumber: NaN } },
    });
    expect(facade?.describeType(type).debugInfo).toEqual({ className: 'W' });
  });

  it('returns null when a window.ng call throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const boom = (): never => {
      throw new Error('not managed');
    };
    const facade = createNgFacade(
      winWith(fullNg({ getOwningComponent: boom, getComponent: boom, getHostElement: boom })),
    );
    expect(facade?.getOwningComponent({})).toBeNull();
    expect(facade?.getComponent(document.createElement('div'))).toBeNull();
    expect(facade?.getHostElement({})).toBeNull();
  });

  it('warns once per method on its first failure', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errors = new Map<string, Error>();
    const boom = (name: string) => (): never => {
      const error = new Error(`${name} failed`);
      errors.set(name, error);
      throw error;
    };
    const facade = createNgFacade(
      winWith({
        getComponent: boom('getComponent'),
        getOwningComponent: boom('getOwningComponent'),
        getHostElement: boom('getHostElement'),
        getDirectiveMetadata: boom('getDirectiveMetadata'),
      }),
    );
    const cmpFailure = new Error('no ɵcmp');
    const type = Object.defineProperty(class {}, 'ɵcmp', {
      get() {
        throw cmpFailure;
      },
    });

    for (let i = 0; i < 2; i++) {
      facade?.getComponent(document.createElement('div'));
      facade?.getOwningComponent({});
      facade?.getHostElement({});
      facade?.getInputs({});
      facade?.describeType(type);
    }

    const message = (method: string) => `ng-origin: window.ng.${method} failed; component data may be missing`;
    expect(warn.mock.calls).toEqual([
      [message('getComponent'), errors.get('getComponent')],
      [message('getOwningComponent'), errors.get('getOwningComponent')],
      [message('getHostElement'), errors.get('getHostElement')],
      [message('getDirectiveMetadata'), errors.get('getDirectiveMetadata')],
      ['ng-origin: reading ɵcmp failed; component data may be missing', cmpFailure],
    ]);
  });

  it('keeps the warnings of each facade apart', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const boom = (): never => {
      throw new Error('not managed');
    };
    createNgFacade(winWith(fullNg({ getComponent: boom })))?.getComponent(document.createElement('div'));
    createNgFacade(winWith(fullNg({ getComponent: boom })))?.getComponent(document.createElement('div'));
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
