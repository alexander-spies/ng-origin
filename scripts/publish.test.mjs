// Runs scripts/publish.sh in a throwaway git repo with a local bare `origin` and stand-ins for npm and gh on PATH, so
// the release paths run end to end without the network. The stand-ins log their calls; NPM_CI_EXIT and
// NPM_PUBLISH_EXIT make `npm run ci` and `npm publish` fail.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const REVERT = 'git checkout -- projects/ng-origin/package.json CHANGELOG.md';

const CHANGELOG = (unreleased) =>
  `# Changelog\n\n## [Unreleased]\n\n${unreleased}## [0.1.0] - 2026-11-29\n\n### Added\n\n- Origin block.\n`;

const NPM = `#!/bin/bash
echo "npm $* (cwd: $(pwd))" >> "$STUB_LOG"
case "$1" in
  whoami) echo tester; exit "\${NPM_WHOAMI_EXIT:-0}" ;;
  view) echo "npm error code E404" >&2; exit 1 ;;
  run) if [[ "$2" == "ci" ]]; then exit "\${NPM_CI_EXIT:-0}"; fi ;;
  publish) exit "\${NPM_PUBLISH_EXIT:-0}" ;;
esac
exit 0
`;
const GH = `#!/bin/bash
printf 'gh' >> "$STUB_LOG"; printf ' [%s]' "$@" >> "$STUB_LOG"; echo >> "$STUB_LOG"
`;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

/** A repo on `main`, pushed to a bare origin, with the release scripts and one Unreleased entry committed. */
function fixture(t, unreleased = '### Added\n\n- Foo.\n\n') {
  const dir = mkdtempSync(join(tmpdir(), 'ng-origin-publish-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo');
  const bin = join(dir, 'bin');
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'projects/ng-origin'), { recursive: true });
  mkdirSync(join(root, 'dist/ng-origin'), { recursive: true });
  mkdirSync(bin);
  for (const file of ['publish.sh', 'release.mjs']) copyFileSync(join(SCRIPTS, file), join(root, 'scripts', file));
  writeFileSync(join(root, '.gitignore'), 'dist\n');
  writeFileSync(join(root, 'projects/ng-origin/package.json'), '{\n  "name": "ng-origin",\n  "version": "0.1.0"\n}\n');
  writeFileSync(join(root, 'CHANGELOG.md'), CHANGELOG(unreleased));
  writeFileSync(join(bin, 'npm'), NPM);
  writeFileSync(join(bin, 'gh'), GH);
  chmodSync(join(bin, 'npm'), 0o755);
  chmodSync(join(bin, 'gh'), 0o755);

  git(dir, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git(dir, 'init', '-q', '-b', 'main', 'repo');
  git(root, 'config', 'user.name', 'Tester');
  git(root, 'config', 'user.email', 'tester@example.com');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'init');
  git(root, 'remote', 'add', 'origin', join(dir, 'origin.git'));
  git(root, 'push', '-q', '-u', 'origin', 'main');
  return { dir, root, bin, log: join(dir, 'stub.log') };
}

/** Runs the script with `input` as the answers to its prompts. */
function publish(fx, input, env = {}) {
  const result = spawnSync('bash', ['scripts/publish.sh'], {
    cwd: fx.root,
    input,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${fx.bin}:${process.env.PATH}`, STUB_LOG: fx.log, ...env },
  });
  const log = existsSync(fx.log) ? readFileSync(fx.log, 'utf8') : '';
  return { status: result.status, out: result.stdout + result.stderr, log };
}

const version = (fx) => JSON.parse(readFileSync(join(fx.root, 'projects/ng-origin/package.json'), 'utf8')).version;

test('a patch release bumps, publishes from dist, commits the two files, tags, pushes and releases', (t) => {
  const fx = fixture(t);
  const run = publish(fx, '1\ny\ny\n');

  assert.equal(run.status, 0, run.out);
  assert.equal(version(fx), '0.1.1');
  assert.match(readFileSync(join(fx.root, 'CHANGELOG.md'), 'utf8'), /^## \[0\.1\.1\] - \d{4}-\d{2}-\d{2}$/m);
  assert.equal(git(fx.root, 'log', '-1', '--format=%s'), 'release: v0.1.1');
  assert.equal(
    git(fx.root, 'show', '--name-only', '--format=', 'HEAD'),
    'CHANGELOG.md\nprojects/ng-origin/package.json',
  );
  assert.match(
    run.log,
    /npm publish --registry=https:\/\/registry\.npmjs\.org\/ --userconfig=\S*\/repo\/\.npmrc\.publish \(cwd: .*\/dist\/ng-origin\)/,
  );
  assert.equal(git(fx.dir, '--git-dir=origin.git', 'tag'), 'v0.1.1');
  assert.match(
    run.log,
    /gh \[release\] \[create\] \[v0\.1\.1\].*\[### Added\n\n- Foo\.\].*\[--verify-tag\] \[--latest\]/s,
  );
});

test("every registry call keeps the npmjs token in the repo's ignored .npmrc.publish, not in ~/.npmrc", (t) => {
  const fx = fixture(t);
  const run = publish(fx, '4\ny\nn\n', { NPM_WHOAMI_EXIT: '1' });

  assert.equal(run.status, 0, run.out);
  const calls = run.log.split('\n').filter((line) => /^npm (whoami|login|view|publish)\b/.test(line));
  assert.deepEqual([...new Set(calls.map((line) => line.split(' ')[1]))].sort(), ['login', 'view', 'whoami']);
  for (const call of calls) {
    assert.match(call, /--registry=https:\/\/registry\.npmjs\.org\/ --userconfig=\S*\/repo\/\.npmrc\.publish\b/, call);
  }
});

test('.npmrc.publish is ignored by git', () => {
  const ignored = spawnSync('git', ['check-ignore', '-q', '.npmrc.publish'], { cwd: join(SCRIPTS, '..') });
  assert.equal(ignored.status, 0);
});

test('the printed revert line keeps CHANGELOG entries that were not staged', (t) => {
  const fx = fixture(t, '');
  writeFileSync(join(fx.root, 'CHANGELOG.md'), CHANGELOG('### Added\n\n- Written just before the release.\n\n'));

  const run = publish(fx, '1\ny\n', { NPM_CI_EXIT: '1' });

  assert.equal(run.status, 1, run.out);
  assert.ok(run.out.includes(REVERT), run.out);
  execFileSync('bash', ['-c', REVERT], { cwd: fx.root });
  assert.equal(version(fx), '0.1.0');
  assert.match(readFileSync(join(fx.root, 'CHANGELOG.md'), 'utf8'), /- Written just before the release\./);
});

test('changes outside the release files stop the release before the bump', (t) => {
  const fx = fixture(t);
  writeFileSync(join(fx.root, 'notes.txt'), 'not part of the release\n');

  const run = publish(fx, '1\ny\ny\ny\n');

  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /not be in the release commit/);
  assert.match(run.out, /notes\.txt/);
  assert.equal(version(fx), '0.1.0');
  assert.doesNotMatch(run.log, /npm publish/);
});

test('a failed npm publish names the resume path and leaves no tag', (t) => {
  const fx = fixture(t);
  const run = publish(fx, '1\ny\n', { NPM_PUBLISH_EXIT: '1' });

  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /npm publish failed/);
  assert.match(run.out, /option 4/);
  assert.doesNotMatch(run.out, /ng-origin@0\.1\.1 published/);
  assert.equal(git(fx.root, 'tag'), '');
});

test('a dry run requested from npm stops before anything runs', (t) => {
  for (const env of [{ npm_config_dry_run: 'true' }, { npm_command: 'publish' }]) {
    const fx = fixture(t);
    const run = publish(fx, '1\ny\ny\n', env);

    assert.equal(run.status, 1, run.out);
    assert.match(run.out, /choose 5/);
    assert.equal(run.log, '');
    assert.equal(version(fx), '0.1.0');
  }
});

test('a branch behind origin stops the release before the bump', (t) => {
  const fx = fixture(t);
  const other = join(fx.dir, 'other');
  git(fx.dir, 'clone', '-q', 'origin.git', 'other');
  git(other, 'config', 'user.name', 'Tester');
  git(other, 'config', 'user.email', 'tester@example.com');
  writeFileSync(join(other, 'merged.txt'), 'merged on GitHub\n');
  git(other, 'add', 'merged.txt');
  git(other, 'commit', '-q', '-m', 'merged on GitHub');
  git(other, 'push', '-q', 'origin', 'main');

  const run = publish(fx, '1\ny\ny\n');

  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /behind origin\/main/);
  assert.equal(version(fx), '0.1.0');
  assert.doesNotMatch(run.log, /npm publish/);
});
