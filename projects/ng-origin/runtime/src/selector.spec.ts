import { describe, expect, it } from 'vitest';
import { formatSelector, matchSelector, packageFor } from './selector';

function host(html: string): Element {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container.firstElementChild as Element;
}

describe('matchSelector and formatSelector', () => {
  it('renders an element selector', () => {
    expect(formatSelector(matchSelector([['ui-link']], host('<ui-link></ui-link>')))).toBe('<ui-link>');
  });

  it('renders the matching attribute alternative', () => {
    const selectors = [
      ['button', 'mat-button', ''],
      ['button', 'mat-flat-button', ''],
    ];
    expect(formatSelector(matchSelector(selectors, host('<button mat-flat-button></button>')))).toBe(
      '<button mat-flat-button>',
    );
  });

  it('keeps the attribute name as written in the selector', () => {
    expect(formatSelector(matchSelector([['', 'uiTooltip', '']], host('<span uitooltip></span>')))).toBe(
      '<span uiTooltip>',
    );
  });

  it.each([[undefined], [[[8, 'x']]], ['x'], [[null]], [[]]])('renders only the tag for malformed %j', (selectors) => {
    expect(formatSelector(matchSelector(selectors, host('<div></div>')))).toBe('<div>');
  });

  it('renders only the tag when nothing matches', () => {
    expect(formatSelector(matchSelector([['button', 'mat-button', '']], host('<div></div>')))).toBe('<div>');
  });

  it('ignores class parts after the first flag', () => {
    expect(formatSelector(matchSelector([['', 'a', '', 8, 'foo']], host('<i a></i>')))).toBe('<i a>');
  });
});

describe('packageFor', () => {
  const m = (tag: string, ...attributes: string[]) => ({ tag, attributes });

  it('uses configured libraries', () => {
    expect(packageFor(m('ui-link'), { 'ui-': 'ui-kit' })).toBe('ui-kit');
  });

  it('knows built-in prefixes', () => {
    expect(packageFor(m('button', 'mat-flat-button'), {})).toBe('@angular/material');
    expect(packageFor(m('cdk-x'), {})).toBe('@angular/cdk');
  });

  it('returns undefined for unknown prefixes', () => {
    expect(packageFor(m('x-foo'), {})).toBeUndefined();
  });

  it('lets configured entries override built-ins', () => {
    expect(packageFor(m('mat-card'), { 'mat-': 'custom' })).toBe('custom');
  });

  it('prefers the longest prefix', () => {
    expect(packageFor(m('ui-link'), { 'ui-': 'a', 'ui-link': 'b' })).toBe('b');
  });
});
