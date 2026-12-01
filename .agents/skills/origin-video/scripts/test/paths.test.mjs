import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOT, paths } from '../lib/paths.mjs';

test("a film's sonic logo and its whisper take sit next to its film.mjs", () => {
  const p = paths('tour');
  assert.equal(p.logo, `${ROOT}/.videos/reference/tour/sonic-logo.flac`);
  assert.equal(p.logoTake, `${ROOT}/.videos/reference/tour/sonic-logo-take.mp3`);
});
