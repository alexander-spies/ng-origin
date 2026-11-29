import { describe, expect, it } from 'vitest';
import { validateConfig } from './config';

function defaults() {
  return { modifier: 'alt', appPrefixes: [], libraries: {}, breakpoints: {}, redact: [] };
}

describe('validateConfig', () => {
  it('applies the defaults without a config', () => {
    expect(validateConfig(undefined)).toEqual({ ok: true, config: defaults() });
    expect(validateConfig({})).toEqual({ ok: true, config: defaults() });
  });

  it('treats options set to undefined as not set', () => {
    expect(validateConfig({ modifier: undefined, context: undefined })).toEqual({ ok: true, config: defaults() });
  });

  it('accepts every option', () => {
    const config = {
      modifier: 'ctrl-shift',
      appPrefixes: ['demo-'],
      libraries: { 'ui-': '@demo/ui-kit' },
      breakpoints: { sm: 0, md: 768 },
      textKeys: () => [],
      context: () => ({}),
      redact: [/ticket-\d+/],
    };

    expect(validateConfig(config)).toEqual({ ok: true, config });
  });

  it('copies lists and maps, so later changes by the app are not taken over unchecked', () => {
    const appPrefixes = ['demo-'];
    const result = validateConfig({ appPrefixes });
    appPrefixes.push('');

    expect(result.ok && result.config.appPrefixes).toEqual(['demo-']);
  });

  it('rejects an unknown modifier', () => {
    expect(validateConfig({ modifier: 'meta' })).toEqual({
      ok: false,
      option: 'modifier',
      message: 'ng-origin: invalid config option "modifier": expected "alt" or "ctrl-shift"',
    });
  });

  it('rejects an empty library prefix or package name', () => {
    const message =
      'ng-origin: invalid config option "libraries": expected a plain object of non-empty package names by non-empty prefix';

    expect(validateConfig({ libraries: { '': 'ui-kit' } })).toEqual({ ok: false, option: 'libraries', message });
    expect(validateConfig({ libraries: { 'ui-': '' } })).toEqual({ ok: false, option: 'libraries', message });
  });

  it('rejects an unknown option and names it', () => {
    expect(validateConfig({ modifer: 'alt' })).toEqual({
      ok: false,
      option: 'modifer',
      message: 'ng-origin: unknown config option "modifer"',
    });
  });

  it.each([
    ['appPrefixes', 'x'],
    ['appPrefixes', ['demo-', '']],
    ['libraries', ['ui-']],
    ['libraries', { 'ui-': 1 }],
    ['libraries', { 'ui-': '' }],
    ['libraries', { '': 'ui-kit' }],
    ['libraries', new Map([['ui-', 'ui-kit']])],
    ['breakpoints', { md: '768' }],
    ['breakpoints', { md: -1 }],
    ['breakpoints', { md: Number.POSITIVE_INFINITY }],
    ['breakpoints', new Map([['md', 768]])],
    ['textKeys', ['key']],
    ['context', 1],
    ['redact', ['x']],
    ['redact', /x/],
  ])('rejects %s set to %o and names it', (option, value) => {
    const result = validateConfig({ [option]: value });

    expect(result).toMatchObject({ ok: false, option });
    expect(result.ok ? '' : result.message).toMatch(new RegExp(`^ng-origin: invalid config option "${option}": `));
  });

  it.each([[null], ['alt'], [['alt']], [new Map()]])('rejects the config %o, which is not a plain object', (config) => {
    expect(validateConfig(config)).toEqual({
      ok: false,
      option: 'config',
      message: 'ng-origin: invalid config: expected a plain object',
    });
  });
});
