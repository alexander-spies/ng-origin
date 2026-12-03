---
name: origin-demo
description: Starts ng-origin's demo app on the library sources and checks a change in a real browser - serve on :4310 (NgModule variant :4311), pick elements with Alt+Click and Alt+Shift+Click through Playwright, read the copied block and the clipboard, screenshot the outline, label and toast. Use when asked to run, start or screenshot the demo, or to confirm that a runtime, overlay or block-format change works in the real app and not only in specs.
---

# Demo: run it and check a change

`projects/demo/` is the app the e2e specs run against. It imports the package from its sources through the paths in
`projects/demo/tsconfig.app.json`, so the dev server rebuilds on a change under `projects/ng-origin/` by itself. It registers
`provideNgOrigin(devToolsConfig)` under `isDevMode()` (`src/app/dev-tools.providers.ts`). The config in
`dev-tools.config.ts` sets `appPrefixes`, `breakpoints`, `context` (the current language), `redact` and `textKeys`
through ngx-translate, so a block from the demo shows every optional line.

| Variant              | Bootstrap                               | Serve (from the repo root)                | Port |
| -------------------- | --------------------------------------- | ----------------------------------------- | ---- |
| standalone (default) | `src/main.ts`, `bootstrapApplication`   | `npx ng serve demo --port 4310`           | 4310 |
| NgModule             | `src/main.module.ts`, `src/module-app/` | `npx ng serve demo -c module --port 4311` | 4311 |

The ports are the ones `playwright.config.ts` uses, so `npm run e2e` reuses a server you started, and the reverse.

Pages:

- `/` is the home page, with most of the elements the specs pick, each with a `data-testid`: Material button, menu and
  select (their panels render in the CDK overlay), form fields, a projected link, a modal `<dialog>`, a popover, and a
  button that another component renders from a template of the page.
- `/items/42/details/notes(sidebar:help)` is a lazy route with parameters plus a named outlet (note cards, help panel).

The demo starts in German; the `lang-en` and `lang-de` buttons switch the language, which changes the translation keys
and the `lang` value in the Context line. `git grep data-testid projects/demo` lists every test id.

## Bring it up

1. `lsof -nP -iTCP:4310 -sTCP:LISTEN` shows whether a demo already runs there (an earlier session's, or the e2e run's).
   Reuse it.
2. Otherwise start `npx ng serve demo --port 4310` as a background command. It is ready once
   `curl -sf -o /dev/null http://localhost:4310/` succeeds, after about half a minute on a cold cache.

Stop what you started, by its PID, when you are done, unless the user wants it kept running.

## Check the change

The script picks elements the way a user does. Run it from the repo root; it drives Playwright's Chromium from the root
devDependencies:

```bash
node .agents/skills/origin-demo/scripts/pick.mjs '[data-testid="material-button"]'
node .agents/skills/origin-demo/scripts/pick.mjs '[data-testid="material-button"]' '[data-testid="paragraph"]'
node .agents/skills/origin-demo/scripts/pick.mjs '[data-testid="note-action"]' --url 'http://localhost:4310/items/42/details/notes(sidebar:help)'
node .agents/skills/origin-demo/scripts/pick.mjs '[data-testid="module-button"]' --url http://localhost:4311/
```

- It opens the URL (default `http://localhost:4310/`) in a fresh browser profile with clipboard access and waits for
  `window.ngOrigin`.
- For each selector, it holds the pick keys over the first visible match and screenshots the outline and label
  (`<n>-hover.png`). Then it clicks and screenshots the toast (`<n>-toast.png`). The first selector is picked; each
  further one is appended, as Alt+Shift+Click does.
- `--keys ctrl-shift` uses the other `modifier` (Ctrl+Shift+Click; Ctrl+Shift+Alt+Click to append), for an app
  configured that way. `--out <dir>` sets the folder for the PNGs; the default is a new folder in the system temp dir.
- It prints the URL, each toast's text, the PNG paths and the copied text (`window.ngOrigin.last`, blocks joined by
  `---`). It also says whether the clipboard holds the same text, and lists the browser's console errors and warnings,
  where the runtime's `ng-origin: …` messages show up.

Exit codes: 0 done; 1 the page is not reachable, `window.ngOrigin` never appeared, no visible element matches, or a
click copied no block; 2 invalid arguments; 3 Playwright or Chromium missing (`npx playwright install chromium` once).

If `window.ngOrigin` never appears, the runtime did not start. The console list then shows a config error or
`ng-origin: failed to start`. The kill switch can't be the cause, since the script's profile is fresh.

For the block alone, without the overlay, `window.ngOrigin.describe(element)` returns it without copying; the e2e
helper `describeBySelector` (`e2e/helpers.ts`) does that.

Open the PNGs with the Read tool and look at them before saying the change works. Then report what you checked: the
URL, the elements, the block, the clipboard result, what the images show, and the console messages.

A check that should last belongs in `e2e/` instead. Give the demo element a `data-testid`, and use the helpers in
`e2e/helpers.ts`: `gotoReady`, `pick`, `describeByTestId`, `readClipboard`, and `hasColor` for the overlay's colour in
a screenshot.
