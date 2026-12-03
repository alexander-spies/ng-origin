// ng-origin's major version follows Angular's: it is the newest Angular major the package supports, so a new Angular
// major brings a new ng-origin major, and the CHANGELOG, the README and the docs page say so.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const pkg = JSON.parse(read('projects/ng-origin/package.json'));
const major = Number(pkg.version.split('.')[0]);

/** The highest major in a range like `^20.0.0 || ^21.0.0 || ^22.0.0`. */
const newestMajor = (range) => Math.max(...[...range.matchAll(/\^(\d+)\./g)].map((m) => Number(m[1])));

test('the major version is the newest Angular major in the peer range', () => {
  assert.equal(major, newestMajor(pkg.peerDependencies['@angular/core']));
  assert.equal(major, newestMajor(pkg.peerDependencies['@angular/router']));
});

test('the CHANGELOG has a section for the current version', () => {
  assert.match(
    read('CHANGELOG.md'),
    new RegExp(`^## \\[${pkg.version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm'),
  );
});

test('the README and the docs page say that the major follows Angular', () => {
  assert.match(read('README.md'), /^### Versioning$/m);
  assert.match(read('README.md'), /major version follows Angular/);
  assert.match(read('docs/index.html'), /Majors follow Angular/);
});
