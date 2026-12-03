<h1>
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="https://raw.githubusercontent.com/alexander-spies/ng-origin/main/docs/assets/brand/banner-dark.svg"
    />
    <img
      src="https://raw.githubusercontent.com/alexander-spies/ng-origin/main/docs/assets/brand/banner-light.svg"
      alt="ng-origin"
      width="640"
    />
  </picture>
</h1>

Alt+Click (⌥ Click on macOS) any element in an Angular dev app to copy where it comes from: route, component, file, library and search anchors. Dev-mode only.

<picture>
  <source
    media="(prefers-color-scheme: dark)"
    srcset="https://raw.githubusercontent.com/alexander-spies/ng-origin/main/docs/assets/brand/how-it-works-dark.svg"
  />
  <img
    src="https://raw.githubusercontent.com/alexander-spies/ng-origin/main/docs/assets/brand/how-it-works-light.svg"
    alt="How it works: hold Alt (⌥ on macOS) to outline an element, Alt+Click (⌥ Click) to copy its origin block, paste it into your agent."
    width="800"
  />
</picture>

## Install

```sh
npm i -D ng-origin
```

## Usage

Register the provider in the app config. Standalone apps add it to `app.config.ts`:

```ts
import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideNgOrigin } from 'ng-origin';

export const appConfig: ApplicationConfig = {
  providers: [
    // ...your other providers
    isDevMode() ? [provideNgOrigin({ appPrefixes: ['app-'], breakpoints: { md: 768, xl: 1440 } })] : [],
  ],
};
```

NgModule apps add it to the `providers` of the root module:

```ts
import { isDevMode, NgModule } from '@angular/core';
import { provideNgOrigin } from 'ng-origin';

@NgModule({
  // ...declarations, imports, bootstrap
  providers: [isDevMode() ? [provideNgOrigin({ appPrefixes: ['app-'] })] : []],
})
export class AppModule {}
```

Then Alt+Click (⌥ Click on macOS) an element in the running app (other keys: [Keys](#keys)). The origin block is copied to the clipboard and a short toast confirms
it.

- The tool runs in dev mode only. Production builds drop the runtime and all of its strings. An empty provider
  function stays in the bundle, and with `ng-origin/ngx-translate` an empty resolver function, because `isDevMode()` is
  a runtime call. Keep the `isDevMode()` guard anyway: it keeps the provider from being registered at all.
- The runtime loads lazily, as a separate chunk, after the app has bootstrapped.
- Server renders skip it. There is no page to pick from.
- To switch it off in one browser, run `localStorage.setItem('ng-origin', 'off')` and reload, see
  [Kill switch](#kill-switch).

## Configuration

`provideNgOrigin(config?)` takes one optional object. Every option is optional.

| Option        | Type                                                    | Default | Example                                  | Meaning                                                                                                                                                 |
| ------------- | ------------------------------------------------------- | ------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modifier`    | `'alt' \| 'ctrl-shift'`                                 | `'alt'` | `'ctrl-shift'`                           | Modifier key combination that, held during a click, picks an element.                                                                                   |
| `appPrefixes` | `readonly string[]`                                     | `[]`    | `['app-']`                               | Prefixes of the app's own CSS classes. The longest class that starts with one becomes the class anchor in the Find line. Each prefix must be non-empty. |
| `libraries`   | `Readonly<Record<string, string>>`                      | `{}`    | `{ 'ui-': 'ui-kit' }`                    | Maps a selector prefix to the name of the library package it belongs to. Prefixes and package names must be non-empty.                                  |
| `breakpoints` | `Readonly<Record<string, number>>`                      | `{}`    | `{ md: 768, xl: 1440 }`                  | Named breakpoints, mapping a name to its minimum width in pixels.                                                                                       |
| `textKeys`    | `(text: string, element: Element) => readonly string[]` | unset   | `(text) => lookupKeys(text)`             | Resolves translation keys for a visible text. See [Translation keys](#translation-keys-ngx-translate) for a ready-made one.                             |
| `context`     | `() => Readonly<Record<string, unknown>>`               | unset   | `() => ({ role: inject(Session).role })` | Supplies extra context values for the block.                                                                                                            |
| `redact`      | `readonly RegExp[]`                                     | `[]`    | `[/ORDER-\d{4}/]`                        | Patterns whose matches are replaced by a redaction marker.                                                                                              |

- `context` and `textKeys` run when an element is picked, not at startup, inside the environment injector's injection
  context. `inject()` works in them, and they see the current state of the app.
- `context` must return a plain object. Any other return value counts as a failure, see [Context](#context).
- A config with the wrong shape logs one `console.error` that names the option, for example
  `ng-origin: invalid config option "modifier": expected "alt" or "ctrl-shift"`. The tool does not start and the app
  keeps running. Unknown options are rejected the same way.

## Keys

The `modifier` option sets the keys. The default is `'alt'`.

| Modifier       | Pick                       | Append                            |
| -------------- | -------------------------- | --------------------------------- |
| `'alt'`        | Alt+Click (macOS: ⌥ Click) | Alt+Shift+Click (macOS: ⌥⇧ Click) |
| `'ctrl-shift'` | Ctrl+Shift+Click           | Ctrl+Shift+Alt+Click              |

On macOS, Alt is the Option key ⌥ and Shift is ⇧.

- While the modifier is held, the element under the pointer is outlined with a label `<name> in <Declared in>`.
  Releasing the modifier, leaving the window or leaving the page hides it.
- On macOS, Ctrl+Click is a secondary click that opens the context menu. Use `'ctrl-shift'` on Windows and Linux.
- Some Linux window managers grab Alt+Click to move windows. Use `'ctrl-shift'` there.
- A pick never reaches the app: no click handler runs, there is no navigation or download, and focus and the text
  selection stay as they were. Keyboard activation and programmatic `click()` calls are never affected. Disabled
  elements can be picked.

### Append

The append gesture adds a block to the last one instead of replacing it. The blocks are joined by a line `---`. The
first append after a reload behaves like a pick. Nothing persists across reloads.

### Toast and clipboard

A toast shows for 2 seconds:

- `ng-origin: copied <Name>` after a pick, where `<Name>` is the `Declared in` component.
- `ng-origin: appended <Name>` after an append.
- `ng-origin: copy failed, see ngOrigin.last` when the clipboard could not be written.
- `ng-origin: pick failed, see console` when the block could not be built. The error is logged with `console.error`,
  and the clipboard and `ngOrigin.last` keep what they held before.

The block is written with the async Clipboard API, with a fallback for pages where it is unavailable. If both fail, the
block is still in `window.ngOrigin.last`.

## Kill switch

To switch the tool off in one browser, run this in the console and reload:

```js
localStorage.setItem('ng-origin', 'off');
```

`localStorage.removeItem('ng-origin')` and a reload switch it on again. While it is off, nothing starts: no listeners
and no `window.ngOrigin`.

## Programmatic access

`window.ngOrigin` is meant for tests and scripts:

- `ngOrigin.last` is the last copied text, including appended blocks, or `null` before the first pick.
- `ngOrigin.describe(element)` returns the block for an element. It does not copy and does not change `last`. It
  throws a `TypeError` for anything that is not an element.

The runtime loads after the app has bootstrapped, so wait for `'ngOrigin' in window` first. Its type is exported as
`NgOriginGlobal`. The `Window` type is not extended, so cast `window` as below. With Playwright:

```ts
import type { NgOriginGlobal } from 'ng-origin';

await page.waitForFunction(() => 'ngOrigin' in window);
const block = await page.evaluate(() =>
  (window as unknown as { ngOrigin: NgOriginGlobal }).ngOrigin.describe(document.querySelector('#save')!),
);
```

## Supported versions

- Peer dependencies: `@angular/core` and `@angular/router` `^20.0.0 || ^21.0.0 || ^22.0.0`. In an app without a router
  the block leaves out the route data.
- Tested with Angular 20.3, Angular Material 20.2, ngx-translate 17 and Chromium. Angular 21 and 22 are allowed by the
  peer range but not tested yet.
- Optional peer dependency: `@ngx-translate/core` `>=17.0.0`, needed only for the `ng-origin/ngx-translate` entry point
  (`ngxTranslateTextKeys`, see [Translation keys](#translation-keys-ngx-translate)).
- The only runtime dependency is `tslib`.
- `ng-origin/runtime` is an internal entry point that the provider loads. Do not import it.

No data leaves the page. The tool makes no network requests, posts no messages to other windows and writes no storage.
A block leaves the page only through the clipboard and `window.ngOrigin`.

### Versioning

The major version follows Angular: it is the newest Angular major that ng-origin supports. ng-origin 22 supports
Angular 20, 21 and 22, as its peer range says. A new Angular major brings a new ng-origin major, and breaking changes
wait for it. Minor and patch releases add features and fixes within the current major.

## Translation keys (ngx-translate)

The block can list the translation keys behind an element's text. The `ng-origin/ngx-translate` entry point ships a
ready-made resolver for [ngx-translate](https://github.com/ngx-translate/core). It needs `@ngx-translate/core` `>=17`,
an optional peer dependency that no other entry point requires. Both ngx-translate 17 and 18 are supported.

```ts
import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideNgOrigin } from 'ng-origin';
import { ngxTranslateTextKeys } from 'ng-origin/ngx-translate';

export const appConfig: ApplicationConfig = {
  providers: [
    // ...
    isDevMode() ? provideNgOrigin({ textKeys: ngxTranslateTextKeys() }) : [],
  ],
};
```

The resolver compares the element's text with the translations already loaded for the current language, flattened to
dot keys such as `checkout.save`. It never triggers loading. Whitespace in the text and in the values is collapsed
before comparing. Matching runs in three tiers:

1. Exact: the value equals the text.
2. Placeholders: the value contains `{{param}}` placeholders that can stand for any non-empty text, so
   `Hello {{name}}` matches `Hello Ada`.
3. Prefix: the text starts with the value, and the rest of the text starts with whitespace or punctuation, so `Save`
   matches `Save, then close`.

Texts longer than 200 characters are only matched exactly. Values without a letter or digit outside their
placeholders, such as `{{name}}` or `{{lastName}}, {{firstName}}`, are ignored, because they would match almost any
text.

The result has at most 3 keys. Earlier tiers come first. Within the exact and placeholder tiers, keys are sorted
alphabetically. In the prefix tier, longer values come first. Function values, as produced by compiled or tracked
translations, are never called. If no translations are loaded, there are no keys.

Without a `TranslateService` in the injector, the Find line shows
`(failed: TranslateService is not provided in the injector provideNgOrigin was registered in)`. Provide ngx-translate
in the same injector as `provideNgOrigin`, or in one of its parents.

`textKeys` accepts any `(text, element) => string[]` function, so another i18n library or a custom lookup can replace
this resolver.

## Block format

The copied text is a plain-text origin block. It has English labels, one line per label, in a fixed order. A line with
nothing to say is left out; there are no placeholders. Items within a line are separated by `·`, and a value cut at
its limit ends with `…`. Every value comes from the running app and is never guessed.

Example:

```
Page: /items/42?tab=history · route items/:itemId → ItemsPage (src/app/items/items-page.ts:14)
Outlet sidebar: HelpPanel (src/app/help/help-panel.ts:6)
Element: <a> "History" · href=/items/42/history · data-testid=item-history-link
Inside: UiLink <ui-link> in UiToolbar <ui-toolbar> (ui-kit) · link=/items/42/history · type=default
Declared in: ItemSummary (src/app/items/item-summary.ts:11)
Projected into: CardShell (src/app/shared/card-shell.ts:5)
Template: projects/ui-kit/src/link/ui-link.html:4
Find: items.history · common.history · .demo-item-summary__actions · data-cypress=item-summary-footer · data-testid=item-history-link
Chain: ItemSummary > ItemList > ItemsPage
Context: lang=en · role=editor · viewport=1440×900 (lg)
```

A component counts as an app component when Angular dev mode provides source information (class name, file, line) for
it. It is written as `ClassName (file:line)`, with the class name taken from that information, so a mangled runtime
name such as `_ItemSummary` still reads `ItemSummary`. Any other component is a library component. It is written with
its runtime class name and selector, never with a file, as in `UiLink <ui-link>` or `UiButton <button ui-button>`. A
single leading underscore that a bundler adds to the class name is dropped, so `_MatButton` reads `MatButton`. The
selector is the host's tag plus the attribute names of the first selector alternative that matches the host. The
package in parentheses comes from the longest configured prefix that starts the selector's tag or one of its attribute
names. Built-in prefixes are `mat-` → `@angular/material` and `cdk-` → `@angular/cdk`. Without a matching prefix the
package is left out.

### Page

`Page: <path>?<query> · route <pattern> → <page component>`

- Path and query come from the app URL. The query is cut at 80 characters.
- The pattern joins the route config paths of the activated routes in the primary outlet with `/`, skipping empty
  paths. It is `/` when all are empty. The page component is the component of the deepest activated primary route that
  has one.
- Without a router the line shows only the path and query.
- If the router state cannot be read, path and query come from `location` and the route reads
  `route (failed: <message>)`. The first such error is logged with `console.warn`.

### Outlet

`Outlet <name>: <component>`

One line per named (non-primary) outlet with an activated component, directly after `Page`. The component is the one
of the deepest activated route in that outlet that has a component. No named outlet, no line.

### Element

`Element: <tag> "<text>" · name=value …`

- Text is the element's own text nodes, or its full text when it has none. Whitespace is collapsed and the text is cut
  at 80 characters.
- Attributes are shown when present with a non-empty value, in this order: `id`, `role`, `type`, `name`, `aria-label`, `title`, `href`,
  `data-cypress`, `data-testid`. Every attribute value is cut at 80 characters. No other attribute is read.
- The `value` attribute and current values are never included. The text of `input`, `textarea`, `select` and
  content-editable elements is never included, nor the text of anything inside them. In those cases the line has no
  quoted text.

### Inside

`Inside: <Component> <selector> (<package>) in <Component> <selector> · input=value · …`

- Shown when the element is in the view of a library component, or is the host of one. It names that component, then
  the library components around it, innermost first, joined with `in`.
- At most 2 levels are shown. When more follow, the names end with ` in …`. A package is written once, after the last
  of consecutive names that share it.
- The inputs are those of the innermost component, by their template binding name, in declaration order. At most 6 are
  shown, each value cut at 60 characters.
- A signal input shows its current value. Values are written as text: strings as they are, numbers and booleans as
  literals, arrays and plain objects as compact JSON. `undefined`, `null`, `''`, `false`, empty arrays and objects,
  functions and values that cannot be written (for example circular objects) are skipped.
- Left out when the element is in the view of an app component and is not a library component's host.

### Declared in

`Declared in: ClassName (file:line)`

The first app component reached from the element by repeatedly moving to the component whose template contains the
current element or component host. That is the component whose template contains the element, or, for an element in a
library component's view, the component whose template contains the outermost library host. Left out when no app
component is found.

### Projected into / Rendered in

`Projected into: <component>` or `Rendered in: CDK overlay`

- Walking up the DOM from the element, skipping the hosts of the `Inside` components, the first component host found is
  printed as `Projected into`. It is left out when that host is the `Declared in` component, or when there is no
  `Declared in` component.
- An element inside a CDK overlay container prints `Rendered in: CDK overlay` instead, and there is no `Projected into`
  line.

### Template

`Template: <file>:<line>`

Read from the `data-ng-source-location` attribute of the element, or of its nearest ancestor with the same owning
component. The line is 1-based. Angular adds the attribute only when it is told to, see [Limits](#limits). Without it
the line is left out. The line points at the template of the element's owner, so inside a library the file is the
library's template, and an npm library without source locations gives no line.

### Find

`Find: <key> · <key> · .<class> · data-cypress=<value> · data-testid=<value>`

Search anchors, in this order. The line is left out when there are none.

- Up to 3 translation keys for the element's text, from the configured `textKeys` resolver. It is called only when the
  element has text.
- The longest class that starts with a configured app prefix, as `.<class>`.
- `data-cypress` and `data-testid`.

The class and test-id anchors are taken from the element itself, or else from its nearest ancestor in the view of the
`Declared in` component that has one. A class on a library host written in the declaring template therefore counts. A
class on an element of another component's view does not.

If the resolver throws or returns something other than an array of strings, the keys are replaced by
`(failed: <message>)`, followed by any class and test-id anchors. The error is also logged with `console.error`.

### Chain

`Chain: <Declared in> > … > <page component>`

The names of the app components from `Declared in` up to and including the page component, library components
skipped. When the page component is not on that path, the chain goes up to the root component. More than 6 names are
shortened to the first 3, `…`, and the last 3. A chain of a single name is left out, for example when the element is
declared in the page component itself.

### Context

`Context: key=value · … · viewport=<width>×<height> (<breakpoint>)`

- The pairs come from the configured `context` callback, in their order. Values are written as in `Inside`, and pairs
  that cannot be written, including `undefined` values, are skipped. The callback must return a plain object. Any other
  return value counts as a failure, for example `(failed: context must return a plain object, got Promise)` from an
  async callback.
- Tip: for state typed by an interface or held in a class instance, spread it into an object literal:
  `context: () => ({ ...inject(Session).snapshot })`.
- The line always ends with the viewport size. The breakpoint name is added when breakpoints are configured and one is
  active: the one with the largest minimum width not above the viewport width.
- If the callback throws or returns something else, the pairs are replaced by `(failed: <message>)`, the viewport
  stays, and the error is logged with `console.error`. The block is still produced and copied.

### Note

`Note: sensitive values redacted`

Every line is scanned for secret-shaped strings, and each match is replaced with `«redacted»`. These are JWTs, `sk-…`
and `sk_live_…` keys, AWS access key ids (`AKIA…`), GitHub and Slack tokens, hex runs of 32 or more characters,
base64-like runs of 32 or more characters that mix upper case, lower case and digits and do not read as identifiers,
and the configured `redact` patterns. A run of letters and digits reads as an identifier when every capital is followed
by two lowercase letters or a digit and the run holds at most two numbers, as in `ApplicationStep2DetailsComponent`.
Ordinary identifiers such as BEM classes, dotted translation keys, file paths, route patterns and component names are
not redacted. A long name with a digit and consecutive capitals, such as `OAuth2CallbackHandlerPageComponent`, is.

The block ends with the note when anything was redacted, or when the picked element is a password field or has an
`autocomplete` value for passwords, one-time codes or payment cards.

### Elements that Angular did not create from a template

An icon's inline SVG, `[innerHTML]` content and nodes inserted by other code have no owning component. Everything
except the class and test-id anchors is resolved from the nearest Angular-rendered ancestor. The anchors are still read
from the picked element and the ancestors in that scope.

### More examples

An element rendered in the CDK overlay:

```
Page: /
Element: <button> "Archive" · role=menuitem
Declared in: Widget (src/app/widget.ts:12)
Rendered in: CDK overlay
Context: viewport=1024×768
```

An app template with a source location, a redacted context value and the closing note:

```
Page: /widgets · route widgets → Widget (src/app/widget/widget.ts:12)
Element: <button> "Archive"
Inside: UiButton <button ui-button> (ui-kit)
Declared in: Widget (src/app/widget/widget.ts:12)
Template: src/app/widget/widget.html:5
Find: widget.archive · .demo-widget__actions
Context: ticket=«redacted» · lang=en · viewport=1024×768 (md)
Note: sensitive values redacted
```

Without the Angular debug API only part of the block is available. The first pick then logs
`ng-origin: window.ng not available; blocks have no component data` with `console.warn`:

```
Page: / · route / → HomePage
Element: <h1> "Welcome"
Find: home.title · .demo-home__title
Context: viewport=1024×768
```

### Limits

- Redaction is best-effort. Review a block before you paste it somewhere you do not trust.
- Only Chromium is tested.
- Picking works with a mouse. There is no touch or pen picking.
- Elements inside closed shadow roots cannot be reached. Open shadow roots are crossed.
- `window.ng` and `ɵcmp` are Angular dev-mode internals. They can change between Angular major versions.
- A template that another app component renders, for example through `ngTemplateOutlet` or a template portal, is
  reported by Angular's debug API as part of the rendering component. `Declared in` then names the rendering
  component, and `Find` takes class and test-id anchors from ancestors in its view. The `Chain` line still lists the
  component that declares the template.
- Numeric limits: text 80, attribute values 80, query 80, input values 60, at most 6 inputs, at most 3 translation
  keys, 2 `Inside` levels, a chain over 6 shown as 3 + `…` + 3.

The `Template` line needs source locations in the DOM. On Angular 22.1.4 and later, enable them in a development
tsconfig only, never in a production build:

```json
{
  "angularCompilerOptions": {
    "enableTemplateSourceLocations": true
  }
}
```

License: MIT
