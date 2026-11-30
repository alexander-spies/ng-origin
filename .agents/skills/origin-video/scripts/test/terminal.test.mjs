import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRAND, esc } from '../lib/look.mjs';
import { terminal } from '../lib/terminal.mjs';

const BEFORE = '<button ui-button class="widget__archive">Archive</button>';
const AFTER = '<button ui-button variant="secondary" class="widget__archive">Archive</button>';
const spec = {
  id: 'paste',
  dur: 8,
  prompt: 'Make "Archive" a secondary button',
  pasted: 9,
  steps: ['Read src/app/widget/widget.html', 'Update src/app/widget/widget.html'],
  diff: { line: 2, before: BEFORE, after: AFTER },
  cap: 'Paste it into your agent. **Right file, right context.**',
  t0: 1.4,
};
const { html, sfx } = terminal(spec);
const text = (h) => h.replace(/<[^>]*>/g, '');

test('the terminal names no agent and no vendor', () => {
  assert.doesNotMatch(html, /claude|copilot|codex|cursor|anthropic|openai|gemini|chatgpt|gpt/i);
});

test('the terminal paints only brand colours', () => {
  const own = html.slice(html.indexOf('.t-term'), html.indexOf('</style>'));
  const hex = [...own.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toUpperCase());
  assert.ok(hex.length > 0);
  for (const h of hex) assert.ok(Object.values(BRAND).includes(h), `${h} is no brand colour`);
});

test('the prompt is a plain > with the instruction and the pasted block as a placeholder', () => {
  const input = html.match(/<div class="t-in"[^>]*>(.*?)<\/div>/)[1];
  assert.match(input, /<span class="t-glyph">&gt;<\/span>/);
  assert.ok(text(input).includes(esc('Make "Archive" a secondary button')));
  assert.ok(text(input).includes('[Pasted text: 9 lines]'));
});

test('the agent reads the file straight away, then updates it', () => {
  const lines = [...html.matchAll(/<div class="t-step"[^>]*>(.*?)<\/div>/g)].map((m) => text(m[1]));
  assert.deepEqual(lines, ['Read src/app/widget/widget.html', 'Update src/app/widget/widget.html']);
});

test('the diff shows line 2 before and after, verbatim, in the error and success colours', () => {
  const del = html.match(/<div class="t-del"[^>]*>(.*?)<\/div>/)[1];
  const add = html.match(/<div class="t-add"[^>]*>(.*?)<\/div>/)[1];
  assert.ok(text(del).endsWith(esc(BEFORE)), text(del));
  assert.ok(text(add).endsWith(esc(AFTER)), text(add));
  assert.match(text(del), /^\s*2 - /);
  assert.match(text(add), /^\s*2 \+ /);
  assert.match(html, new RegExp(`\\.t-del\\{[^}]*color:${BRAND.err}`));
  assert.match(html, new RegExp(`\\.t-add\\{[^}]*color:${BRAND.ok}`));
});

test('the instruction types at 34 characters a second from t0, with its sound', () => {
  const n = spec.prompt.length;
  assert.match(
    html,
    new RegExp(`"duration":${Math.round((n / 34) * 100) / 100},"ease":"steps\\(${n}\\)"\\}, 1\\.4\\);`),
  );
  assert.ok(sfx.some(([f, at]) => f === 'typing' && at === 1.4));
});

test('the terminal registers its timeline', () => {
  assert.match(html, /window\.__timelines\["paste"\] = tl/);
});
