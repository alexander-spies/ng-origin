import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dist = resolve('dist/ng-origin');
const problems = [];
// Built from parts so this tracked file does not itself contain the forbidden terms.
const FORBIDDEN = new RegExp(['soft' + 'garden', 'ne' + 'xus'].join('|'), 'i');

const out = execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: dist, encoding: 'utf8' });
const files = new Set(JSON.parse(out)[0].files.map((f) => f.path));

const normalize = (p) => p.replace(/^\.\//, '');
const pkg = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'));
const exportsMap = typeof pkg.exports === 'object' && pkg.exports !== null ? pkg.exports : {};
for (const entryPoint of ['.', './runtime', './ngx-translate']) {
  if (!Object.hasOwn(exportsMap, entryPoint)) problems.push(`exports["${entryPoint}"] is missing from package.json`);
}
for (const [key, entry] of Object.entries(exportsMap)) {
  if (typeof entry !== 'object' || entry === null) continue;
  for (const field of ['types', 'default']) {
    if (typeof entry[field] === 'string' && !files.has(normalize(entry[field]))) {
      problems.push(`exports["${key}"].${field} is missing from the package: ${entry[field]}`);
    }
  }
}

for (const required of ['README.md', 'LICENSE', 'CHANGELOG.md']) {
  if (!files.has(required)) problems.push(`required file missing: ${required}`);
}

for (const file of files) {
  if (/\.spec\.|(^|\/)testing\//.test(file)) problems.push(`test file packed: ${file}`);
  let content;
  try {
    content = readFileSync(join(dist, file), 'utf8');
  } catch (error) {
    problems.push(`cannot read packed file ${file}: ${error?.code ?? error}`);
    continue;
  }
  if (FORBIDDEN.test(content)) problems.push(`forbidden term in content: ${file}`);
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`pack-check: ${problem}`);
  process.exit(1);
}
console.log(`pack-check: OK (${files.size} files)`);
