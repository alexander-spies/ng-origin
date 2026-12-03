# Project overview

ng-origin is a dev tool for Angular apps: Alt+Click on any element in a dev build copies a plain-text origin block
(page and route, the element, the library component it belongs to, the declaring component with file and line, the
projection host, the template location, search anchors, the component chain and app context), ready to paste into a
coding agent or an issue. It is a public MIT project, published to npm as `ng-origin`.

This repo is an Angular CLI workspace on npm:

- `projects/ng-origin/` is the package, with three entry points:
  - `ng-origin` (`src/`): `provideNgOrigin` and the public types.
  - `ng-origin/runtime` (`runtime/src/`): everything that runs once the tool is on (picker, overlay, describe, block
    format, redaction). It is internal: the provider loads it as a separate chunk and calls its `ɵstart`.
  - `ng-origin/ngx-translate` (`ngx-translate/src/`): `ngxTranslateTextKeys`, for the optional `@ngx-translate/core`
    peer.

  `testing/` holds the spec helpers (a fake `window.ng`, an injector, the JIT setup); they are never packed.

- `projects/demo/` is the app the e2e tests and manual checks run against (skill `origin-demo`). Its `module`
  configuration bootstraps an NgModule (`main.module.ts`); `package` builds against `dist/ng-origin` like a consumer
  app, and `unguarded` registers the provider without the `isDevMode()` guard. `check:prod` uses the last two.
- `projects/tour/` and `projects/ui-kit/` are the app and library shown in the product film (skill `origin-video`).
  Neither is part of the package.
- `e2e/` holds the Playwright specs against the demo. `scripts/` holds the release, pack and production-bundle checks
  with their tests. `docs/` is the GitHub Pages site: one `index.html`, with the film under `docs/assets/video/`.

# Architecture

The tool exists only in dev mode. `provideNgOrigin` registers an environment initializer. Inside
`if (typeof ngDevMode === 'undefined' || ngDevMode)` it returns during a server render or when the `localStorage` item
`ng-origin` is `off` (the kill switch). Otherwise it calls `import('ng-origin/runtime')` and `ɵstart`. Everything that
names ng-origin stays inside that block, so optimized builds drop it with the block. `npm run check:prod` proves this
by building the demo for production with and without the guard and searching the output for the runtime's strings.

In the runtime:

- `start.ts` checks the config (`config.ts`) and defines a frozen `window.ngOrigin` (`last`, `describe(element)`). It
  creates the overlay and installs the picker outside the zone. When the app's injector is destroyed, it tears all of
  that down again.
- `describe.ts` collects the facts of a pick: `element.ts`, the route (`route.ts`, `router-adapter.ts`), the components
  (`ng-facade.ts`, `source-location.ts`) and the search anchors (`selector.ts`). `format/block.ts` writes them in a
  fixed line order. Each value is redacted (`redact.ts`) before it is cut, and each finished line once more.
- `overlay/overlay.ts` draws the outline, label and toast. They live in a `popover="manual"` root with a shadow root
  and `all: initial`, so the app's CSS cannot reach them, and are raised above modal dialogs and popovers. Without the
  Popover API they fall back to a fixed layer.
- Angular internals are read only in `ng-facade.ts` (the dev-mode global `window.ng`) and `router-adapter.ts`. Both
  must work across the whole peer range (Angular 20 to 22). A part that is missing or has a different shape becomes a
  `(failed: …)` value in the block or a warning, never an exception in the app.

# Tech stack and commands

Angular 20.3 in the workspace (Material and CDK 20.2), TypeScript 5.9, ng-packagr, Vitest 3 on jsdom, Playwright,
ESLint 9 with angular-eslint, and Prettier (single quotes, width 120). Node 22.22.2 or later. `package.json` holds the
exact versions.

```bash
npm run ci            # What CI runs: lint, format:check, typecheck, test, test:scripts, build:lib, pack:check, check:prod, e2e
npm test              # Vitest: the package specs (projects/ng-origin/**/*.spec.ts)
npm run test:scripts  # node --test for scripts/*.test.mjs
npm run e2e           # Playwright; serves the demo on 4310 and its NgModule variant on 4311, or reuses running servers
npm run build:lib     # dist/ng-origin, with README, LICENSE and CHANGELOG copied in
npm run pack:check    # The packed files: exports map, required files, no test files, no forbidden terms
npm run check:prod    # Optimized demo builds contain no ng-origin code (builds twice, slow)
npm run format        # Prettier, writing
```

`npm run publish` (`scripts/publish.sh`) releases to npm; run it only when the maintainer asks. The skills' own scripts
have their own tests, which `npm run ci` does not run: `node --test .agents/skills/<skill>/scripts/test/*.test.mjs`.

# Things the tooling won't catch

- No data leaves the page: the runtime makes no network requests, posts no messages to other windows and writes no
  storage. The README promises this, and nothing checks it.
- The tool never breaks the app it runs in. Errors are logged once with the `ng-origin: ` prefix that every console
  message carries, and they show in the block as `(failed: …)`.
- Every value that goes into the block passes through `clean` in `format/block.ts`: it is redacted, then cut.
- The public API is `provideNgOrigin`, the types exported from `src/public-api.ts`, and `ngxTranslateTextKeys`.
  `ng-origin/runtime` is internal, and neither app code nor the docs import it.
- A user-visible change updates three places in the same commit. The README section that describes it (Usage,
  Configuration, Keys, Block format and so on). A line under `## [Unreleased]` in `CHANGELOG.md`, because the release
  refuses an empty Unreleased section and takes the GitHub release notes from it. And `docs/index.html` where the page
  covers it ("What gets copied", "Install", "Keys"); `scripts/docs-page.test.mjs` checks only its setup lines.
- The major version is the newest Angular major the package supports (`scripts/versioning.test.mjs`). Breaking changes
  wait for the next Angular major. The README says which Angular versions are tested; change that only together with
  the tests.
- The repo and the package are public: tracked files and commit messages name no employer, customer or internal
  product. `FORBIDDEN` in `scripts/check-pack.mjs` checks only the package.
- A change to the block format or to the overlay's look makes the film's recorded output stale: `origin-video` reads
  `.videos/reference/tour/real-output.json`. Record it again with `real-output.mjs` before the film changes next.
- Commit messages are Conventional Commits, scoped by area: `runtime`, `ngx-translate`, `demo`, `e2e`, `video`,
  `release`. Changes to the README and the page are `docs:`.

# Personal configuration

`CLAUDE.md` is a committed symlink to this file, so Claude Code, which reads `CLAUDE.md` rather than `AGENTS.md`, gets
the same instructions as every other agent. Personal instructions for this repo go into the gitignored
`CLAUDE.local.md` (Claude Code loads it right after `CLAUDE.md`), and instructions for every project go into
`~/.claude/CLAUDE.md`. Don't replace the symlink with a file of your own.

# Skills

Task guides live in `.agents/skills/` (the directory Codex and Copilot read natively), one folder per topic with a
`SKILL.md`. Claude Code reads only `.claude/skills/`, which holds one relative symlink per skill. It loads a skill when
the task matches the skill's description.

Project skills and agents carry the `origin-` prefix, and only those are committed (see `.gitignore`). A new project
skill is a folder `.agents/skills/origin-<name>/` plus its symlink:
`ln -s ../../.agents/skills/origin-<name> .claude/skills/origin-<name>`. Personal skills and agents in `.claude/skills/`
and `.claude/agents/` without the prefix stay local. Don't give a personal skill the `origin-` prefix or a project
skill's name: a personal skill with the same name silently overrides the project one.

| Skill          | Covers                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------- |
| `origin-demo`  | Running the demo and checking a change in a real browser: pick, read the block, see the overlay |
| `origin-video` | Making or changing the product film (the tour) with HyperFrames, keeping its house style        |

# Subagents

Claude Code subagents in `.claude/agents/`:

| Agent                         | Purpose                                                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `origin-branch-code-reviewer` | Reviews the branch against the project conventions before a PR (runs on Sonnet); leaves correctness bugs to a general code review |
