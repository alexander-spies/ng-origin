import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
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
    expect(facade?.getInputs(instance)).toEqual({ ok: 1 });
  });

  it('tolerates malformed metadata', () => {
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
});
