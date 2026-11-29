import { describe, expect, it } from 'vitest';
import { readElement } from './element';

function fixture(html: string): Element {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild as Element;
}

describe('readElement', () => {
  it('reads a link', () => {
    expect(readElement(fixture('<a href="/orders?sf=active">Show all (57)</a>'))).toEqual({
      tag: 'a',
      text: 'Show all (57)',
      attributes: [['href', '/orders?sf=active']],
      sensitive: false,
    });
  });

  it('prefers own text nodes', () => {
    expect(readElement(fixture('<div>Own <b>bold</b> text</div>')).text).toBe('Own text');
  });

  it('uses descendant text without own text', () => {
    expect(readElement(fixture('<button><span>Save changes</span></button>')).text).toBe('Save changes');
  });

  it('keeps allowlisted attributes in allowlist order', () => {
    const el = fixture(
      '<div data-testid="t" class="c" style="x:y" title="ti" id="i" aria-describedby="d" value="v" role="r"></div>',
    );
    expect(readElement(el).attributes.map(([name]) => name)).toEqual(['id', 'role', 'title', 'data-testid']);
  });

  it('never reads form values', () => {
    const input = fixture('<input name="email" value="a@b.de">');
    const info = readElement(input);
    expect(info.text).toBeUndefined();
    expect(JSON.stringify(info)).not.toContain('a@b.de');

    const textarea = fixture('<textarea>secret</textarea>') as HTMLTextAreaElement;
    textarea.value = 'typed';
    expect(readElement(textarea).text).toBeUndefined();

    expect(readElement(fixture('<select><option>One</option></select>')).text).toBeUndefined();
    expect(readElement(fixture('<div contenteditable>Draft</div>')).text).toBeUndefined();
  });

  it.each([
    ['<div><div contenteditable>typed draft</div></div>', undefined],
    ['<div><textarea>initial</textarea></div>', undefined],
    ['<div><select><option>One</option></select></div>', undefined],
    ['<label><textarea>secret</textarea></label>', undefined],
    ['<label>Notes <textarea>secret</textarea></label>', 'Notes'],
    ['<div contenteditable><p>typed</p></div>', undefined],
    ['<div contenteditable><p contenteditable="false">island</p></div>', undefined],
  ])('never leaks control text through wrappers: %s', (html, expected) => {
    const root = fixture(html);
    const target = html.startsWith('<div contenteditable>') ? root.firstElementChild! : root;
    expect(readElement(target).text).toBe(expected);
  });

  it('reads no text for an option inside a select', () => {
    const select = fixture('<select><option>One</option></select>');
    expect(readElement(select.querySelector('option')!).text).toBeUndefined();
  });

  it.each([
    ['type="password"', true],
    ['autocomplete="current-password"', true],
    ['autocomplete="new-password"', true],
    ['autocomplete="one-time-code"', true],
    ['autocomplete="cc-number"', true],
    ['autocomplete="billing cc-exp"', true],
    ['autocomplete="email"', false],
  ])('detects sensitive fields: %s', (attrs, expected) => {
    expect(readElement(fixture(`<input ${attrs}>`)).sensitive).toBe(expected);
  });

  it('reads SVG elements', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.appendChild(path);
    expect(readElement(path).tag).toBe('path');
  });

  it('omits attributes whose value is empty or whitespace only', () => {
    const el = fixture('<a href="/x" title="" aria-label="   " id=" "></a>');
    expect(readElement(el).attributes).toEqual([['href', '/x']]);
  });

  it('keeps a non-empty title next to omitted empty attributes', () => {
    const el = fixture('<a href="/x" title="Open" aria-label=""></a>');
    expect(readElement(el).attributes).toEqual([
      ['title', 'Open'],
      ['href', '/x'],
    ]);
  });
});
