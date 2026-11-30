import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { BASE, BRAND, FONTS, capHtml } from '../lib/look.mjs';
import { TL, caption, composition } from '../lib/timeline.mjs';

const words = (html) =>
  [...html.matchAll(/<span class="w([^"]*)"([^>]*)>([^<]*)<\/span>/g)].map(([, cls, attrs, text]) => ({
    em: cls.includes('em'),
    attrs,
    text,
  }));

test('caption marks the closing part', () => {
  const w = words(capHtml('x', 'Change inputs. **See it live.**'));
  assert.deepEqual(
    w.map((s) => s.text),
    ['Change ', 'inputs. ', 'See ', 'it ', 'live.'],
  );
  assert.deepEqual(
    w.map((s) => s.em),
    [false, false, true, true, true],
  );
});

test('the caption highlight is plain brand magenta', () => {
  assert.equal(BRAND.magenta, '#FF00C8');
  assert.match(BASE, /\.em\{color:#FF00C8\}/);
  assert.doesNotMatch(capHtml('x', 'a **b**'), /gradient|background/);
  assert.doesNotMatch(BASE + FONTS, /gradient\([^)]*(#078bfa|#00cfea|#244bff|#a20cf0)|#080d19|#f1f5f9/i);
});

test('caption escapes', () => {
  const html = capHtml('x', 'a < b');
  assert.equal(
    words(html)
      .map((s) => s.text)
      .join(''),
    'a &lt; b',
  );
  assert.equal(html.replace(/<[^>]*>/g, '').includes('<'), false);
});

test('composition registers its timeline', () => {
  const tl = new TL();
  caption(tl, 'intro', 0.3);
  const html = composition({ id: 'intro', dur: 4, style: '.a{}', body: '<p>hi</p>', tl });
  assert.match(html, /data-composition-id="intro"/);
  assert.match(html, /data-duration="4"/);
  assert.ok(html.includes('window.__timelines["intro"] = tl'));
  assert.ok(html.indexOf(FONTS) > -1 && html.indexOf(FONTS) < html.indexOf(BASE));
  assert.ok(html.includes('tl.fromTo("#intro-cap .w"'));
});

test('TL writes absolute positions', () => {
  assert.equal(
    new TL().ft('#a', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 1.234).toString(),
    'tl.fromTo("#a", {"opacity":0}, {"opacity":1,"duration":0.2}, 1.23);',
  );
});

test('fonts are local', () => {
  assert.equal(FONTS.includes('http'), false);
  assert.match(FONTS, /'Inter Origin'/);
  assert.match(FONTS, /'JBM Origin'/);
});

// The characters the films set in both faces: arrow, middle dot, multiplication sign, guillemets, ellipsis.
const NEEDED = [0x2192, 0xb7, 0xd7, 0xab, 0xbb, 0x2026];
const FONT_DIR = new URL('../../assets/fonts/', import.meta.url);

// The code points a WOFF2 file maps: decompress its table stream (one brotli block) and read the cmap, which is
// table 0 and, like every table but glyf, loca and hmtx, stored untransformed.
function cmapOf(file) {
  const b = readFileSync(file);
  const numTables = b.readUInt16BE(12);
  let o = 48;
  const base128 = () => {
    let v = 0;
    for (;;) {
      const x = b[o++];
      v = v * 128 + (x & 0x7f);
      if (!(x & 0x80)) return v;
    }
  };
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = b[o++];
    const idx = flags & 63;
    if (idx === 63) o += 4;
    const version = flags >> 6;
    const length = base128();
    const transformed = idx === 10 || idx === 11 ? version === 0 : version !== 0;
    tables.push({ idx, length: transformed ? base128() : length });
  }
  const data = brotliDecompressSync(b.subarray(o + 0, o + b.readUInt32BE(20)));
  let at = 0;
  for (const t of tables) {
    if (t.idx === 0) {
      const cmap = data.subarray(at, at + t.length);
      const subs = [...Array(cmap.readUInt16BE(2))].map((_, i) => cmap.readUInt32BE(8 + i * 8));
      return (cp) =>
        subs.some((s) => {
          const fmt = cmap.readUInt16BE(s);
          if (fmt === 12) {
            for (let g = cmap.readUInt32BE(s + 12), k = 0; k < g; k++) {
              const r = s + 16 + k * 12;
              if (cp >= cmap.readUInt32BE(r) && cp <= cmap.readUInt32BE(r + 4)) return true;
            }
            return false;
          }
          if (fmt !== 4) return false;
          const segs = cmap.readUInt16BE(s + 6) / 2;
          for (let k = 0; k < segs; k++) {
            const end = cmap.readUInt16BE(s + 14 + k * 2);
            const start = cmap.readUInt16BE(s + 16 + segs * 2 + k * 2);
            if (cp <= end) return cp >= start && (cmap.readUInt16BE(s + 16 + segs * 6 + k * 2) !== 0 || cp !== 0xffff);
          }
          return false;
        });
    }
    at += t.length;
  }
  throw new Error(`${file}: no cmap`);
}

test('both fonts are the full releases and cover the characters the films use', () => {
  for (const f of ['InterVariable.woff2', 'JetBrainsMono[wght].woff2']) {
    const has = cmapOf(new URL(f, FONT_DIR));
    const missing = NEEDED.filter((cp) => !has(cp)).map((cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    assert.deepEqual(missing, [], `${f} lacks ${missing.join(' ')}`);
  }
  assert.match(FONTS, /InterVariable\.woff2/);
  assert.match(FONTS, /JetBrainsMono\[wght\]\.woff2/);
});

test('the cursor stays hidden until a beat shows it', () => {
  assert.match(BASE, /\.cur-p\{opacity:0\}/);
});
