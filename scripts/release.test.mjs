import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { bumpRelease, nextVersion, releaseNotes, rollChangelog, today } from './release.mjs';

const HEAD = `# Changelog

All notable changes to this project are documented in this file.

`;
const RELEASED = `## [0.1.0] - 2026-11-29

### Added

- Origin block.
- Hover outline.
`;

function changelog(unreleased) {
  return `${HEAD}## [Unreleased]\n\n${unreleased}${RELEASED}`;
}

test('nextVersion bumps patch, minor and major', () => {
  assert.equal(nextVersion('0.1.0', 'patch'), '0.1.1');
  assert.equal(nextVersion('0.1.0', 'minor'), '0.2.0');
  assert.equal(nextVersion('0.1.0', 'major'), '1.0.0');
  assert.equal(nextVersion('1.9.9', 'minor'), '1.10.0');
});

test('nextVersion refuses other bumps and versions that are not plain X.Y.Z', () => {
  assert.throws(() => nextVersion('0.1.0', 'beta'));
  assert.throws(() => nextVersion('0.1', 'patch'));
  assert.throws(() => nextVersion('0.1.0-beta.1', 'patch'));
});

test('rollChangelog moves Unreleased into a dated version section', () => {
  const before = changelog('### Added\n\n- Foo.\n\n');
  const after = rollChangelog(before, '0.2.0', '2026-12-24');

  assert.ok(
    after.includes('## [Unreleased]\n\n## [0.2.0] - 2026-12-24\n\n### Added\n\n- Foo.\n\n## [0.1.0] - 2026-11-29'),
    after,
  );
  assert.ok(after.startsWith(HEAD));
  assert.ok(after.endsWith(RELEASED));
});

test('rollChangelog refuses an empty Unreleased section', () => {
  assert.throws(() => rollChangelog(changelog(''), '0.2.0', '2026-12-24'), /Unreleased section is empty/);
});

test('rollChangelog refuses an Unreleased section with headings only', () => {
  assert.throws(
    () => rollChangelog(changelog('### Added\n\n### Fixed\n\n'), '0.2.0', '2026-12-24'),
    /Unreleased section is empty/,
  );
});

test('rollChangelog refuses a CHANGELOG without an Unreleased heading', () => {
  assert.throws(() => rollChangelog(`${HEAD}${RELEASED}`, '0.2.0', '2026-12-24'), /no ## \[Unreleased\] section/);
});

test('rollChangelog refuses a version that already has a section', () => {
  assert.throws(
    () => rollChangelog(changelog('### Added\n\n- Foo.\n\n'), '0.1.0', '2026-12-24'),
    /already has a section for 0\.1\.0/,
  );
});

test('releaseNotes returns the last section up to the end of the file', () => {
  const notes = releaseNotes(changelog(''), '0.1.0');

  assert.ok(notes.startsWith('### Added'), notes);
  assert.ok(notes.endsWith('- Hover outline.'), notes);
});

test('releaseNotes stops before the next section', () => {
  const text = rollChangelog(changelog('### Fixed\n\n- Bar.\n\n'), '0.2.0', '2026-12-24');

  assert.equal(releaseNotes(text, '0.2.0'), '### Fixed\n\n- Bar.');
});

test('releaseNotes refuses a version without a section', () => {
  assert.throws(() => releaseNotes(changelog(''), '9.9.9'), /no section for 9\.9\.9/);
});

function fixtureRoot(unreleased) {
  const root = mkdtempSync(join(tmpdir(), 'ng-origin-release-'));
  mkdirSync(join(root, 'projects/ng-origin'), { recursive: true });
  writeFileSync(
    join(root, 'projects/ng-origin/package.json'),
    `${JSON.stringify({ name: 'ng-origin', version: '0.1.0', license: 'MIT' }, null, 2)}\n`,
  );
  writeFileSync(join(root, 'CHANGELOG.md'), changelog(unreleased));
  return root;
}

test('bumpRelease writes the new version and the rolled CHANGELOG', () => {
  const root = fixtureRoot('### Added\n\n- Foo.\n\n');

  assert.equal(bumpRelease({ root, bump: 'minor', date: '2026-12-24' }), '0.2.0');

  const pkgText = readFileSync(join(root, 'projects/ng-origin/package.json'), 'utf8');
  assert.deepEqual(JSON.parse(pkgText), { name: 'ng-origin', version: '0.2.0', license: 'MIT' });
  assert.ok(pkgText.endsWith('}\n'));
  assert.match(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), /^## \[0\.2\.0\] - 2026-12-24$/m);
});

test('bumpRelease leaves both files untouched when the CHANGELOG refuses', () => {
  const root = fixtureRoot('');
  const pkgBefore = readFileSync(join(root, 'projects/ng-origin/package.json'), 'utf8');
  const changelogBefore = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');

  assert.throws(() => bumpRelease({ root, bump: 'patch', date: '2026-12-24' }), /Unreleased section is empty/);
  assert.equal(readFileSync(join(root, 'projects/ng-origin/package.json'), 'utf8'), pkgBefore);
  assert.equal(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), changelogBefore);
});

test('today is a local YYYY-MM-DD date', () => {
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
});
