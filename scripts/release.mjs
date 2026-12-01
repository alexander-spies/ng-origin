// Version and CHANGELOG steps of a release, called by scripts/publish.sh:
//   node scripts/release.mjs version            prints the version in projects/ng-origin/package.json
//   node scripts/release.mjs bump <type>        patch | minor | major: writes the next version and rolls the CHANGELOG
//   node scripts/release.mjs notes <version>    prints that version's CHANGELOG section, the GitHub release notes
//   node scripts/release.mjs check <version>    exits 1 when the CHANGELOG has no section for the version
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACKAGE = 'projects/ng-origin/package.json';
const CHANGELOG = 'CHANGELOG.md';
const UNRELEASED = '## [Unreleased]';

export function nextVersion(version, bump) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`not a plain X.Y.Z version: ${version}`);
  const [major, minor, patch] = match.slice(1).map(Number);
  switch (bump) {
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'major':
      return `${major + 1}.0.0`;
    default:
      throw new Error(`not a bump: ${bump} (patch, minor or major)`);
  }
}

/** The index of the next `## [` heading after `from`, or the line count. */
function sectionEnd(lines, from) {
  const next = lines.findIndex((line, i) => i > from && line.startsWith('## ['));
  return next === -1 ? lines.length : next;
}

/** Moves the Unreleased entries into a `## [<version>] - <date>` section below an emptied Unreleased heading. */
export function rollChangelog(changelog, version, date) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.trim() === UNRELEASED);
  if (start === -1) throw new Error(`${CHANGELOG} has no ${UNRELEASED} section`);
  if (lines.some((line) => line.startsWith(`## [${version}]`))) {
    throw new Error(`${CHANGELOG} already has a section for ${version}`);
  }
  const end = sectionEnd(lines, start);
  const body = lines.slice(start + 1, end);
  // Headings alone (`### Added`) are no entries.
  if (!body.some((line) => line.trim() !== '' && !line.startsWith('###'))) {
    throw new Error(`the Unreleased section is empty: add the release's changes to ${CHANGELOG} first`);
  }
  return [...lines.slice(0, start + 1), '', `## [${version}] - ${date}`, ...body, ...lines.slice(end)].join('\n');
}

/** The body of a version's section, without its heading: the GitHub release notes. */
export function releaseNotes(changelog, version) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  if (start === -1) throw new Error(`${CHANGELOG} has no section for ${version}`);
  return lines
    .slice(start + 1, sectionEnd(lines, start))
    .join('\n')
    .trim();
}

/** Writes the next version and the rolled CHANGELOG. Rolls first, so a refusal leaves both files as they were. */
export function bumpRelease({ root, bump, date }) {
  const pkgPath = join(root, PACKAGE);
  const changelogPath = join(root, CHANGELOG);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const version = nextVersion(pkg.version, bump);
  const changelog = rollChangelog(readFileSync(changelogPath, 'utf8'), version, date);
  pkg.version = version;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  writeFileSync(changelogPath, changelog);
  return version;
}

export function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function main([command, arg]) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const changelog = () => readFileSync(join(root, CHANGELOG), 'utf8');
  switch (command) {
    case 'version':
      return JSON.parse(readFileSync(join(root, PACKAGE), 'utf8')).version;
    case 'bump':
      return bumpRelease({ root, bump: arg, date: today() });
    case 'notes':
      return releaseNotes(changelog(), arg);
    case 'check':
      releaseNotes(changelog(), arg);
      return undefined;
    default:
      throw new Error('usage: node scripts/release.mjs version | bump <patch|minor|major> | notes <v> | check <v>');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const out = main(process.argv.slice(2));
    if (out !== undefined) console.log(out);
  } catch (error) {
    console.error(`release: ${error.message}`);
    process.exit(1);
  }
}
