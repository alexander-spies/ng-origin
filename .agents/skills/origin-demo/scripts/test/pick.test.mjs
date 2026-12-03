import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs, pickKeys } from '../pick.mjs';

test('selectors, with the demo on 4310, Alt and a temp folder by default', () => {
  assert.deepEqual(parseArgs(['[data-testid="title"]', '[data-testid="paragraph"]']), {
    selectors: ['[data-testid="title"]', '[data-testid="paragraph"]'],
    url: 'http://localhost:4310/',
    keys: 'alt',
    out: undefined,
  });
});

test('an option takes the argument after it', () => {
  const options = parseArgs(['--url', 'http://localhost:4311/', 'button', '--keys', 'ctrl-shift', '--out', 'shots']);
  assert.deepEqual(options, { selectors: ['button'], url: 'http://localhost:4311/', keys: 'ctrl-shift', out: 'shots' });
});

test('refuses no selector, an unknown option, a missing value and other keys', () => {
  assert.throws(() => parseArgs([]), /selector/);
  assert.throws(() => parseArgs(['a', '--port', '4310']), /unknown option --port/);
  assert.throws(() => parseArgs(['a', '--url']), /--url needs a value/);
  assert.throws(() => parseArgs(['a', '--url', '--keys', 'alt']), /--url needs a value/);
  assert.throws(() => parseArgs(['a', '--keys', 'meta']), /--keys/);
});

test('a pick holds the modifier; an append adds Shift to Alt, or Alt to Ctrl+Shift', () => {
  assert.deepEqual(pickKeys('alt', false), ['Alt']);
  assert.deepEqual(pickKeys('alt', true), ['Alt', 'Shift']);
  assert.deepEqual(pickKeys('ctrl-shift', false), ['Control', 'Shift']);
  assert.deepEqual(pickKeys('ctrl-shift', true), ['Control', 'Shift', 'Alt']);
});
