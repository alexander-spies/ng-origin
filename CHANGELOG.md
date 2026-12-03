# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [22.0.0] - 2026-12-03

### Added

- Origin block: Alt+Click any element in an Angular dev app to copy a plain-text block with the page and route, the
  element, the library component it belongs to, the declaring component with file and line, the projection host or
  CDK overlay it is rendered in, the template location (Angular 22.1.4 and later with `enableTemplateSourceLocations`),
  search anchors, the component chain and app context. Secret-shaped values are redacted.
- Alt+Click copies the block and Alt+Shift+Click appends to the last one. The `modifier` option also offers
  `ctrl-shift` as an alternative key combination.
- Hover outline and label while the modifier is held, and a toast after a copy. Both are drawn above modal dialogs
  and popovers.
- Clipboard fallback for pages where the async Clipboard API is unavailable.
- Kill switch: `localStorage.setItem('ng-origin', 'off')` switches the tool off in one browser.
- `window.ngOrigin` with `last` and `describe(element)` for tests and scripts, and its type `NgOriginGlobal`.
- `provideNgOrigin` with configuration (`modifier`, `appPrefixes`, `libraries`, `breakpoints`, `textKeys`, `context`,
  `redact`). It runs in dev mode only. Production builds drop the runtime and all of its strings; an empty provider
  function (and, with `ng-origin/ngx-translate`, an empty resolver function) stays, because `isDevMode()` is a runtime
  call.
- The `ng-origin/ngx-translate` entry point with `ngxTranslateTextKeys` to list the translation keys behind an
  element's text.
