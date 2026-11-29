// Checks that optimized production builds of the demo contain no ng-origin code. Two positive controls keep the check
// from passing by accident: the built package must hold every string the scan looks for, and each build's license
// listing must name the package, which shows that the build used it.
//
//   node scripts/check-prod-bundle.mjs                            build the package and the demo twice, scan both
//   node scripts/check-prod-bundle.mjs --scan <dir> [--unguarded]  scan an existing build output only
//
// The demo is built against the built package, like a consumer app: the `package` configuration drops the tsconfig
// paths to the library sources, and dist/ng-origin is copied into node_modules for the duration of the check. The
// `unguarded` configuration swaps in a registration without the isDevMode() guard.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

// The source of the regex that splits translation values at their `{{ param }}` placeholders in `matchTextKeys`
// (ngx-translate/src/matcher.ts). Minifiers keep regex literals verbatim, and neither Angular nor ngx-translate uses
// this pattern, so it shows that the translation-key matcher, which has no strings of its own, was left behind by the
// dev-mode guard.
const MATCHER_MARKER = '{{\\s*[^}]+?\\s*}}';
// No production build may contain these, in any file: the global, the toast text, the redaction patterns and the
// matcher.
const EVERY_BUILD = ['ngOrigin', 'copy failed, see', 'redacted', 'sk_live_', 'AKIA', MATCHER_MARKER];
// Under the isDevMode() guard not even the package name may remain, apart from the license listing below. The demo's
// own code never contains it.
const GUARDED_ONLY = ['ng-origin'];
// isDevMode() is a runtime call, so the bundler keeps the calls to provideNgOrigin and ngxTranslateTextKeys, reduced to
// an empty initializer and an empty resolver. Their package is then named in the license listing; only there is that
// allowed.
const LICENSES = '3rdpartylicenses.txt';
// Each build must list the package there: a build without it would pass the scan without having used ng-origin at all.
const LICENSED = 'Package: ng-origin';

const PACKAGE = resolve('dist/ng-origin');
const INSTALLED = resolve('node_modules/ng-origin');
const USAGE = 'usage: node scripts/check-prod-bundle.mjs [--scan <dir> [--unguarded]]';

function run(command, args) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { stdio: 'inherit' });
}

function listFiles(dir) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isFile());
}

/** Reads every file under `dir` as text and prints each forbidden string it holds. Returns whether it is clean. */
function scan(dir, guarded) {
  const label = guarded ? 'guarded' : 'unguarded';
  const files = listFiles(dir);
  if (files.length === 0) {
    console.error(`${label}: no files in ${dir}`);
    return false;
  }
  let clean = true;
  for (const file of files) {
    const forbidden = guarded && basename(file) !== LICENSES ? [...EVERY_BUILD, ...GUARDED_ONLY] : EVERY_BUILD;
    const content = readFileSync(file, 'utf8');
    for (const string of forbidden) {
      if (content.includes(string)) {
        console.error(`${relative(process.cwd(), file)}: "${string}"`);
        clean = false;
      }
    }
  }
  if (clean) {
    console.log(`${label}: clean`);
  }
  return clean;
}

/**
 * The positive control: every forbidden string must be in the built package, else a scan could not find it in a build
 * either. The matcher marker must be in the ngx-translate entry point. Prints each one missing; returns whether all are
 * there.
 */
function packageHoldsForbidden() {
  const dir = join(PACKAGE, 'fesm2022');
  const label = relative(process.cwd(), dir);
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') }));
  let complete = true;
  for (const string of [...EVERY_BUILD, ...GUARDED_ONLY]) {
    if (!files.some((file) => file.content.includes(string))) {
      console.error(`${label}: "${string}" is in no .mjs file, so the scan could not find it`);
      complete = false;
    }
  }
  if (!files.some((file) => file.name.includes('ngx-translate') && file.content.includes(MATCHER_MARKER))) {
    console.error(`${label}: the ngx-translate entry point lacks the matcher marker`);
    complete = false;
  }
  if (complete) {
    console.log(`${label}: holds every forbidden string`);
  }
  return complete;
}

/** Whether the build's license listing names the package, which shows that the build used it. */
function buildUsedPackage(dir) {
  const listings = listFiles(dir).filter((file) => basename(file) === LICENSES);
  if (listings.length === 0) {
    console.error(`${dir}: no ${LICENSES}`);
    return false;
  }
  if (!listings.some((file) => readFileSync(file, 'utf8').includes(LICENSED))) {
    console.error(`${dir}: ${LICENSES} does not list "${LICENSED}"`);
    return false;
  }
  console.log(`${dir}: ${LICENSES} lists "${LICENSED}"`);
  return true;
}

function buildDemo(name, configurations) {
  const outputPath = `dist/check/${name}`;
  run('npx', ['ng', 'build', 'demo', '-c', configurations, '--output-path', outputPath]);
  return outputPath;
}

function checkAll() {
  run('npm', ['run', 'build:lib']);
  console.log();
  if (!packageHoldsForbidden()) {
    return false;
  }
  try {
    rmSync(INSTALLED, { recursive: true, force: true });
    cpSync(PACKAGE, INSTALLED, { recursive: true });
    const guarded = buildDemo('guarded', 'production,package');
    const unguarded = buildDemo('unguarded', 'production,package,unguarded');
    console.log();
    const used = [buildUsedPackage(guarded), buildUsedPackage(unguarded)].every(Boolean);
    const guardedClean = scan(guarded, true);
    const unguardedClean = scan(unguarded, false);
    return used && guardedClean && unguardedClean;
  } finally {
    rmSync(INSTALLED, { recursive: true, force: true });
  }
}

function main(args) {
  if (args.length === 0) {
    return checkAll();
  }
  const scanOnly =
    args[0] === '--scan' &&
    args[1] !== undefined &&
    !args[1].startsWith('--') &&
    (args.length === 2 || (args.length === 3 && args[2] === '--unguarded'));
  if (!scanOnly) {
    console.error(USAGE);
    return false;
  }
  return scan(args[1], args[2] !== '--unguarded');
}

try {
  if (!main(process.argv.slice(2))) {
    process.exitCode = 1;
  }
} catch (error) {
  // A failed build has printed its own output, so its message is enough; any other error gets its stack.
  const fromChild = error instanceof Error && 'status' in error && 'pid' in error;
  console.error(`check-prod-bundle: ${fromChild ? error.message : error instanceof Error ? error.stack : error}`);
  process.exitCode = 1;
}
