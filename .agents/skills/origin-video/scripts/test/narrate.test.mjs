import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logoMissing } from '../narrate.mjs';

const title = [{ id: 'title', kind: 'title' }];
const none = () => false;
const some = () => true;

test('a real run on a film with a title needs its sonic logo before any line is voiced', () => {
  assert.match(
    logoMissing(title, '/x/sonic-logo.flac', false, none),
    /no sonic logo at \/x\/sonic-logo\.flac.*sonic-logo\.mjs/,
  );
});

test('no message when the logo exists, in a dry run, or without a title', () => {
  assert.equal(logoMissing(title, '/x/l.flac', false, some), null);
  assert.equal(logoMissing(title, '/x/l.flac', true, none), null);
  assert.equal(logoMissing([{ id: 'a', kind: 'app' }], '/x/l.flac', false, none), null);
});
