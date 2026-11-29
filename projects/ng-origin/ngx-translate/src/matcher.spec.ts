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

  it('ignores values without a letter or digit outside their placeholders', () => {
    const list = entries(['name.full', '{{lastName}}, {{firstName}}'], ['dash', '–'], ['range', '{{a}} – {{b}}']);
    expect(matchTextKeys('Ja, gerne', list)).toEqual([]);
    expect(matchTextKeys('–', list)).toEqual([]);
    expect(matchTextKeys('1 – 5', list)).toEqual([]);
    expect(matchTextKeys('Seite 1 von 5', entries(['page', 'Seite {{n}} von {{total}}']))).toEqual(['page']);
  });

  it('lets each placeholder stand for at least one character', () => {
    expect(matchTextKeys('Hallo !', entries(['greet', 'Hallo {{name}}!']))).toEqual([]);
    expect(matchTextKeys('ab x', entries(['pair', '{{a}}{{b}} x']))).toEqual(['pair']);
    expect(matchTextKeys('a x', entries(['pair', '{{a}}{{b}} x']))).toEqual([]);
  });

  it('matches the literal parts between placeholders in order', () => {
    const list = entries(['range', '{{a}} von {{b}} bis {{c}}']);
    expect(matchTextKeys('1 von 2 bis 3', list)).toEqual(['range']);
    expect(matchTextKeys('1 bis 2 von 3', list)).toEqual([]);
    // A placeholder may hold text that repeats a literal part.
    expect(matchTextKeys('a-b-c-Ende', entries(['parts', '{{a}}-{{b}}-Ende']))).toEqual(['parts']);
    expect(matchTextKeys('von von bis bis bis', list)).toEqual(['range']);
  });

  it('matches placeholders and prefixes only for texts up to 200 characters', () => {
    const list = entries(['count', '{{n}} neue Bewerbungen'], ['prefix', 'Alle']);
    const pad = (length: number, tail: string) => 'x'.repeat(length - tail.length) + tail;
    expect(matchTextKeys(pad(200, ' neue Bewerbungen'), list)).toEqual(['count']);
    expect(matchTextKeys(pad(201, ' neue Bewerbungen'), list)).toEqual([]);
    expect(matchTextKeys('Alle ' + 'x'.repeat(195), list)).toEqual(['prefix']);
    expect(matchTextKeys('Alle ' + 'x'.repeat(196), list)).toEqual([]);
    const long = 'Lang '.repeat(60).trim();
    expect(matchTextKeys(long, entries(['long', long]))).toEqual(['long']);
  });

  it.each([
    // 2469 characters, three placeholders: a backtracking regex took about 30 s here.
    ['2469 characters, 3 placeholders', 'a '.repeat(1234) + 'b', '{{x}} a {{y}} a {{z}} a.'],
    // 399 characters, six placeholders.
    ['399 characters, 6 placeholders', 'a '.repeat(199) + 'b', '{{p}} a {{q}} a {{r}} a {{s}} a {{t}} a {{u}} a.'],
    // 199 characters, six placeholders: under the length limit, so the placeholder tier runs.
    ['199 characters, 6 placeholders', 'a '.repeat(99) + 'b', '{{p}} a {{q}} a {{r}} a {{s}} a {{t}} a {{u}} a.'],
  ])('stays fast and returns no false key for %s', (_name, text, value) => {
    const started = performance.now();
    const keys = matchTextKeys(text, entries(['bad.key', value]));
    expect(performance.now() - started).toBeLessThan(50);
    expect(keys).toEqual([]);
  });
});
