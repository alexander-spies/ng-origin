import { describe, expect, it } from 'vitest';
import { collapseWhitespace, renderValue, truncate } from './values';

describe('values', () => {
  it('renders strings, numbers and booleans as literals', () => {
    expect(renderValue('a b')).toBe('a b');
    expect(renderValue(3)).toBe('3');
    expect(renderValue(false)).toBe('false');
  });

  it('renders arrays and plain objects as compact JSON', () => {
    expect(renderValue({ id: 3 })).toBe('{"id":3}');
    expect(renderValue([1, 'x'])).toBe('[1,"x"]');
  });

  it('skips values it cannot write', () => {
    const c: Record<string, unknown> = {};
    c['self'] = c;
    for (const v of [c, () => 1, undefined, null, Symbol('s'), 10n, new Map(), new Date(0)]) {
      expect(renderValue(v)).toBeUndefined();
    }
  });

  it('skips a value that throws when inspected', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    expect(renderValue(proxy)).toBeUndefined();
    const list = Proxy.revocable<unknown[]>([], {});
    list.revoke();
    expect(renderValue(list.proxy)).toBeUndefined();
  });

  it('truncates to the limit and appends …', () => {
    expect(truncate('abcdef', 4)).toBe('abcd…');
    expect(truncate('abcd', 4)).toBe('abcd');
    expect(truncate('😀😀😀', 2)).toBe('😀😀…');
  });

  it('collapses whitespace', () => {
    expect(collapseWhitespace('  a \n\t b ')).toBe('a b');
  });
});
