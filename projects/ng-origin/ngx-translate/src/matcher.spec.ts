import { describe, expect, it, vi } from 'vitest';
import { flattenTranslations, matchTextKeys } from './matcher';

describe('flattenTranslations', () => {
  it('flattens nested objects to dot keys', () => {
    expect(flattenTranslations({ global: { action: { viewAll: 'Alle anzeigen' } } })).toEqual([
      ['global.action.viewAll', 'Alle anzeigen'],
    ]);
  });

  it('never calls function values', () => {
    const fn = vi.fn();
    const result = flattenTranslations({
      a: 'Eins',
      fn,
      list: ['x', 'y'],
      n: 3,
      nested: { b: 'Zwei', fn },
    });
    expect(fn).not.toHaveBeenCalled();
    expect(result).toEqual([
      ['a', 'Eins'],
      ['nested.b', 'Zwei'],
    ]);
  });

  it('skips cyclic references', () => {
    const root: Record<string, unknown> = { a: 'Eins' };
    root['self'] = root;
    expect(flattenTranslations(root)).toEqual([['a', 'Eins']]);
  });

  it('returns nothing for non-object input', () => {
    expect(flattenTranslations(undefined)).toEqual([]);
    expect(flattenTranslations('text')).toEqual([]);
    expect(flattenTranslations(null)).toEqual([]);
  });
});

describe('matchTextKeys', () => {
  const entries = (...pairs: [string, string][]) => pairs;

  it('matches exactly', () => {
    expect(matchTextKeys('Speichern', entries(['global.action.save', 'Speichern']))).toEqual(['global.action.save']);
  });

  it('matches a parameter placeholder', () => {
    const list = entries(['dashboard.newApplications', '{{count}} neue Bewerbungen']);
    expect(matchTextKeys('57 neue Bewerbungen', list)).toEqual(['dashboard.newApplications']);
    const spaced = entries(['dashboard.newApplications', '{{ count }} neue Bewerbungen']);
    expect(matchTextKeys('57 neue Bewerbungen', spaced)).toEqual(['dashboard.newApplications']);
  });

  it('matches a suffix after whitespace or punctuation', () => {
    const list = entries(['global.action.viewAll', 'Alle anzeigen']);
    expect(matchTextKeys('Alle anzeigen (57)', list)).toEqual(['global.action.viewAll']);
    expect(matchTextKeys('Alle anzeigen: 57', list)).toEqual(['global.action.viewAll']);
  });

  it('does not match a prefix inside a word', () => {
    expect(matchTextKeys('Speicherplatz', entries(['global.action.save', 'Speicher']))).toEqual([]);
  });

  it('collapses whitespace on both sides', () => {
    expect(matchTextKeys('  Alle\n anzeigen ', entries(['global.action.viewAll', 'Alle   anzeigen']))).toEqual([
      'global.action.viewAll',
    ]);
  });

  it('escapes regex characters in values', () => {
    expect(matchTextKeys('Preis (EUR)?', entries(['price', 'Preis (EUR)?']))).toEqual(['price']);
    expect(matchTextKeys('Preis EUR', entries(['price', 'Preis (EUR)?']))).toEqual([]);
    expect(matchTextKeys('Preis 5?', entries(['price', 'Preis {{x}}?']))).toEqual(['price']);
  });

  it('returns at most three, alphabetical within exact', () => {
    const list = entries(['d.x', 'Abbrechen'], ['a.x', 'Abbrechen'], ['c.x', 'Abbrechen'], ['b.x', 'Abbrechen']);
    expect(matchTextKeys('Abbrechen', list)).toEqual(['a.x', 'b.x', 'c.x']);
  });

  it('lists exact before placeholder before prefix', () => {
    const list = entries(['a.prefix', 'Alle'], ['b.param', '{{n}} anzeigen'], ['c.exact', '5 anzeigen']);
    expect(matchTextKeys('5 anzeigen', list)).toEqual(['c.exact', 'b.param']);
    const mixed = entries(['z.exact', 'Alle anzeigen'], ['a.prefix', 'Alle']);
    expect(matchTextKeys('Alle anzeigen', mixed)).toEqual(['z.exact', 'a.prefix']);
  });

  it('lists longer prefix values first', () => {
    const list = entries(['a.short', 'Alle'], ['b.long', 'Alle anzeigen'], ['c.mid', 'Alle anz']);
    expect(matchTextKeys('Alle anzeigen (3)', list)).toEqual(['b.long', 'a.short']);
  });

  it('ignores values that consist only of placeholders', () => {
    expect(matchTextKeys('Anything', entries(['a', '{{name}}'], ['b', '{{a}} {{b}}']))).toEqual([]);
    expect(matchTextKeys('57 neue Bewerbungen', entries(['a', '{{count}} neue Bewerbungen']))).toEqual(['a']);
  });

  it('never matches empty values or empty text', () => {
    expect(matchTextKeys('Speichern', entries(['a', ''], ['b', '   ']))).toEqual([]);
    expect(matchTextKeys('  ', entries(['a', '']))).toEqual([]);
  });
});
