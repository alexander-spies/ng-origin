import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeNg } from '../../testing/fake-ng';
import type { ResolvedConfig } from './config';
import { buildDescription, type DescribeDeps, hoverLabel } from './describe';
import type { NgFacade } from './ng-facade';
import type { RouteInfo } from './route';

/** Fixtures mark the picked element with `data-pick` (not `id`, which the `Element` line would show). */
function setup(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  const pick = (name = ''): Element => root.querySelector(`[data-pick="${name}"]`) as Element;
  return { ...fakeNg(root), pick };
}

function config(overrides: Partial<ResolvedConfig> = {}): ResolvedConfig {
  return { modifier: 'alt', appPrefixes: [], libraries: {}, breakpoints: {}, redact: [], ...overrides };
}

function route(overrides: Partial<RouteInfo> = {}): () => RouteInfo {
  return () => ({ path: '/', query: '', outlets: [], ...overrides });
}

function deps(overrides: Partial<DescribeDeps> = {}): DescribeDeps {
  return {
    ng: undefined,
    config: config(),
    route: route(),
    inContext: (fn) => fn(),
    viewport: () => ({ width: 1024, height: 768 }),
    ...overrides,
  };
}

function labels(block: string): string[] {
  return block.split('\n').map((line) => line.split(': ')[0]);
}

function line(block: string, label: string): string | undefined {
  return block.split('\n').find((l) => l.startsWith(`${label}: `));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildDescription', () => {
  it('produces every line', () => {
    // The <a> belongs to UiLink's view, so its `Template` is UiLink's template (here a workspace library).
    const { ng, pick, type } = setup(`
      <demo-app data-component="App" data-app="src/app/app.ts:9">
        <demo-items-page data-component="ItemsPage" data-app="src/app/items/items-page.ts:14" data-owner="App">
          <demo-item-list data-component="ItemList" data-app="src/app/items/item-list.ts:8" data-owner="ItemsPage">
            <demo-item-summary data-component="ItemSummary" data-app="src/app/items/item-summary.ts:11"
              data-owner="ItemList">
              <demo-card-shell data-component="CardShell" data-app="src/app/shared/card-shell.ts:5"
                data-owner="ItemSummary">
                <div class="demo-card-shell__body" data-owner="CardShell">
                  <footer class="demo-item-summary__footer" data-owner="ItemSummary"
                    data-cypress="item-summary-footer">
                    <ui-toolbar class="demo-item-summary__actions" data-component="UiToolbar"
                      data-owner="ItemSummary" data-selectors='[["ui-toolbar"]]'>
                      <div class="ui-toolbar__end" data-owner="UiToolbar">
                        <ui-link data-component="UiLink" data-owner="UiToolbar" data-selectors='[["ui-link"]]'
                          data-inputs='{"link":"/items/42/history","type":"default","disabled":false}'>
                          <a data-pick data-owner="UiLink" href="/items/42/history" data-testid="item-history-link"
                            data-ng-source-location="projects/ui-kit/src/link/ui-link.html@o:96,l:3,c:2">History</a>
                        </ui-link>
                      </div>
                    </ui-toolbar>
                  </footer>
                </div>
              </demo-card-shell>
            </demo-item-summary>
          </demo-item-list>
        </demo-items-page>
        <demo-help-panel data-component="HelpPanel" data-app="src/app/help/help-panel.ts:6" data-owner="App">
        </demo-help-panel>
      </demo-app>`);

    const description = buildDescription(
      pick(),
      deps({
        ng,
        config: config({
          appPrefixes: ['demo-'],
          libraries: { 'ui-': 'ui-kit' },
          breakpoints: { md: 768, lg: 1280 },
          textKeys: () => ['items.history', 'common.history'],
          context: () => ({ lang: 'en', role: 'editor' }),
        }),
        route: route({
          path: '/items/42',
          query: 'tab=history',
          pattern: 'items/:itemId',
          pageType: type('ItemsPage'),
          outlets: [{ name: 'sidebar', type: type('HelpPanel') }],
        }),
        viewport: () => ({ width: 1440, height: 900 }),
      }),
    );

    expect(description.text).toBe(
      [
        'Page: /items/42?tab=history · route items/:itemId → ItemsPage (src/app/items/items-page.ts:14)',
        'Outlet sidebar: HelpPanel (src/app/help/help-panel.ts:6)',
        'Element: <a> "History" · href=/items/42/history · data-testid=item-history-link',
        'Inside: UiLink <ui-link> in UiToolbar <ui-toolbar> (ui-kit) · link=/items/42/history · type=default',
        'Declared in: ItemSummary (src/app/items/item-summary.ts:11)',
        'Projected into: CardShell (src/app/shared/card-shell.ts:5)',
        'Template: projects/ui-kit/src/link/ui-link.html:4',
        'Find: items.history · common.history · .demo-item-summary__actions · data-cypress=item-summary-footer · ' +
          'data-testid=item-history-link',
        'Chain: ItemSummary > ItemList > ItemsPage',
        'Context: lang=en · role=editor · viewport=1440×900 (lg)',
      ].join('\n'),
    );
    expect(description.labelName).toBe('ui-link');
    expect(description.declaredInName).toBe('ItemSummary');
  });

  it('degraded block without facade', () => {
    class HomePage {}
    const { pick } = setup(`
      <demo-home data-component="HomePage" data-app="src/app/home.ts:4">
        <h1 data-pick class="demo-home__title" data-owner="HomePage">Welcome</h1>
      </demo-home>`);

    const description = buildDescription(
      pick(),
      deps({
        ng: undefined,
        config: config({ appPrefixes: ['demo-'], textKeys: () => ['home.title'] }),
        route: route({ pattern: '/', pageType: HomePage }),
      }),
    );

    expect(labels(description.text)).toEqual(['Page', 'Element', 'Find', 'Context']);
    expect(description.text).toBe(
      [
        'Page: / · route / → HomePage',
        'Element: <h1> "Welcome"',
        'Find: home.title · .demo-home__title',
        'Context: viewport=1024×768',
      ].join('\n'),
    );
    expect(description.labelName).toBe('h1');
    expect(description.declaredInName).toBeUndefined();
  });

  it('describes detached elements and body', () => {
    const facades: (NgFacade | undefined)[] = [fakeNg(document.createElement('div')).ng, undefined];
    for (const el of [document.createElement('div'), document.body]) {
      for (const ng of facades) {
        const description = buildDescription(el, deps({ ng }));
        expect(line(description.text, 'Element')).toBe(`Element: <${el.localName}>`);
      }
    }
  });

  it('writes app and library components', () => {
    const fake = setup(`
      <demo-page data-component="Page" data-app="">
        <demo-widget data-component="_Widget" data-app="src/app/widget.ts" data-owner="Page">
          <ui-card data-component="UiCard" data-owner="_Widget" data-selectors='[["ui-card"]]'>
            <div class="ui-card__body" data-owner="UiCard">
              <a data-pick data-owner="_Widget">Open</a>
            </div>
          </ui-card>
        </demo-widget>
      </demo-page>`);
    // A mangled runtime class name: the source information names the class without the underscore.
    const ng: NgFacade = {
      ...fake.ng,
      describeType: (type) => {
        const info = fake.ng.describeType(type);
        const debugInfo = info.debugInfo && {
          ...info.debugInfo,
          className: info.debugInfo.className.replace(/^_/, ''),
        };
        return debugInfo === undefined ? info : { ...info, debugInfo };
      },
    };
    class UiPanel {}

    const description = buildDescription(
      fake.pick(),
      deps({
        ng,
        config: config({ libraries: { 'ui-': 'ui-kit' } }),
        route: route({
          path: '/widgets',
          pageType: fake.type('Page'),
          outlets: [{ name: 'aside', type: UiPanel }],
        }),
      }),
    );

    expect(description.text).toBe(
      [
        'Page: /widgets → Page',
        'Outlet aside: UiPanel',
        'Element: <a> "Open"',
        'Declared in: Widget (src/app/widget.ts)',
        'Projected into: UiCard <ui-card> (ui-kit)',
        'Chain: Widget > Page',
        'Context: viewport=1024×768',
      ].join('\n'),
    );
    expect(description.declaredInName).toBe('Widget');
  });

  it('drops the bundler underscore from library class names', () => {
    // esbuild compiles `class UiLink { static ɵfac … }` to `var UiLink = class _UiLink …`.
    const { ng, pick } = setup(`
      <demo-page data-component="Page" data-app="src/app/page.ts:3">
        <ui-shell data-component="_UiShell" data-owner="Page" data-selectors='[["ui-shell"]]'>
          <div data-owner="_UiShell">
            <ui-link data-component="_UiLink" data-owner="Page" data-selectors='[["ui-link"]]'>
              <a data-pick data-owner="_UiLink">Open</a>
            </ui-link>
          </div>
        </ui-shell>
      </demo-page>`);
    const named = (name: string) => ({ [name]: class {} })[name];

    const description = buildDescription(
      pick(),
      deps({
        ng,
        config: config({ libraries: { 'ui-': 'ui-kit' } }),
        route: route({
          outlets: [
            { name: 'one', type: named('_UiPanel') },
            { name: 'two', type: named('_lower') },
            { name: 'three', type: named('__Double') },
          ],
        }),
      }),
    );

    expect(line(description.text, 'Inside')).toBe('Inside: UiLink <ui-link> (ui-kit)');
    expect(line(description.text, 'Projected into')).toBe('Projected into: UiShell <ui-shell> (ui-kit)');
    expect(description.text).toContain('Outlet one: UiPanel\nOutlet two: _lower\nOutlet three: __Double\n');

    // Without the facade, the page component has no source information and is written with its runtime name.
    const degraded = buildDescription(pick(), deps({ route: route({ pageType: named('_HomePage') }) }));
    expect(line(degraded.text, 'Page')).toBe('Page: / → HomePage');
  });

  it('marks elements rendered in the CDK overlay', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="src/app/widget.ts:12"></demo-widget>
      <div class="cdk-overlay-container">
        <div class="cdk-overlay-pane">
          <ui-menu data-component="UiMenu" data-owner="Widget" data-selectors='[["ui-menu"]]'>
            <button data-pick role="menuitem" data-owner="Widget">Archive</button>
          </ui-menu>
        </div>
      </div>`);

    const { text } = buildDescription(pick(), deps({ ng }));

    expect(text).toBe(
      [
        'Page: /',
        'Element: <button> "Archive" · role=menuitem',
        'Declared in: Widget (src/app/widget.ts:12)',
        'Rendered in: CDK overlay',
        'Context: viewport=1024×768',
      ].join('\n'),
    );
  });

  it('class anchor is the longest app-prefixed class', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="src/app/widget.ts:12">
        <a data-pick class="demo-widget demo-widget__header__link other-much-longer-class-name" data-owner="Widget"></a>
      </demo-widget>`);

    const { text } = buildDescription(pick(), deps({ ng, config: config({ appPrefixes: ['demo-'] }) }));

    expect(line(text, 'Find')).toBe('Find: .demo-widget__header__link');
  });

  it('takes class anchors from SVG ancestors', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="src/app/widget.ts:12">
        <svg class="demo-icon__svg" data-owner="Widget"><path data-pick d="M0 0h8v8H0z" data-owner="Widget"></path></svg>
      </demo-widget>`);

    const { text } = buildDescription(pick(), deps({ ng, config: config({ appPrefixes: ['demo-'] }) }));

    expect(line(text, 'Find')).toBe('Find: .demo-icon__svg');
  });

  it('textKeys gets the element text and the element', () => {
    const { pick } = setup(`<button data-pick>  Save
      changes </button><div data-pick="empty"></div>`);
    const textKeys = vi.fn((text: string, element: Element) => [text, element.localName, 'c', 'd']);

    const { text } = buildDescription(pick(), deps({ config: config({ textKeys }) }));

    expect(textKeys).toHaveBeenCalledTimes(1);
    expect(textKeys).toHaveBeenCalledWith('Save changes', pick());
    expect(line(text, 'Find')).toBe('Find: Save changes · button · c');

    textKeys.mockClear();
    const empty = buildDescription(pick('empty'), deps({ config: config({ textKeys }) }));

    expect(textKeys).not.toHaveBeenCalled();
    expect(line(empty.text, 'Find')).toBeUndefined();
  });

  it('reports odd callback failures', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { pick } = setup(`<a data-pick class="demo-link">Open</a>`);
    const describeWith = (overrides: Partial<ResolvedConfig>): string =>
      buildDescription(pick(), deps({ config: config({ appPrefixes: ['demo-'], ...overrides }) })).text;

    const noUser = new Error('no user');
    const thrown = describeWith({
      context: () => {
        throw noUser;
      },
    });
    expect(line(thrown, 'Context')).toBe('Context: (failed: no user) · viewport=1024×768');
    expect(errorLog).toHaveBeenCalledWith('ng-origin: context callback failed', noUser);

    const thrownString = describeWith({
      context: () => {
        throw 'x';
      },
    });
    expect(line(thrownString, 'Context')).toBe('Context: (failed: x) · viewport=1024×768');
    expect(errorLog).toHaveBeenLastCalledWith('ng-origin: context callback failed', 'x');

    const unprintable = describeWith({
      context: () => {
        throw Object.create(null);
      },
    });
    expect(line(unprintable, 'Context')).toBe('Context: (failed: unknown error) · viewport=1024×768');

    const noMessage = describeWith({
      context: () => {
        throw new TypeError();
      },
    });
    expect(line(noMessage, 'Context')).toBe('Context: (failed: TypeError) · viewport=1024×768');

    const contextGot = (value: unknown): string | undefined =>
      line(describeWith({ context: () => value as never }), 'Context');
    expect(contextGot(Promise.resolve({}))).toBe(
      'Context: (failed: context must return a plain object, got Promise) · viewport=1024×768',
    );
    expect(contextGot(['a'])).toBe(
      'Context: (failed: context must return a plain object, got Array) · viewport=1024×768',
    );
    expect(contextGot(new Map())).toBe(
      'Context: (failed: context must return a plain object, got Map) · viewport=1024×768',
    );
    expect(contextGot(null)).toBe(
      'Context: (failed: context must return a plain object, got null) · viewport=1024×768',
    );
    expect(contextGot(undefined)).toBe(
      'Context: (failed: context must return a plain object, got undefined) · viewport=1024×768',
    );
    class Session {}
    expect(contextGot(new Session())).toBe(
      'Context: (failed: context must return a plain object, got Session) · viewport=1024×768',
    );

    const keysGot = (value: unknown): string | undefined =>
      line(describeWith({ textKeys: () => value as never }), 'Find');
    expect(keysGot('a')).toBe('Find: (failed: textKeys must return an array of strings, got string) · .demo-link');
    expect(keysGot(Promise.resolve(['a']))).toBe(
      'Find: (failed: textKeys must return an array of strings, got Promise) · .demo-link',
    );
    expect(keysGot(['a', 1])).toBe(
      'Find: (failed: textKeys must return an array of strings, got Array containing number) · .demo-link',
    );
    expect(keysGot(['a', null])).toBe(
      'Find: (failed: textKeys must return an array of strings, got Array containing null) · .demo-link',
    );

    const missing = describeWith({
      textKeys: () => {
        throw new Error('TranslateService missing');
      },
    });
    expect(line(missing, 'Find')).toBe('Find: (failed: TranslateService missing) · .demo-link');
    expect(errorLog).toHaveBeenLastCalledWith('ng-origin: textKeys callback failed', expect.any(Error));
  });

  it('still describes an element whose input and context values throw when inspected', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const fake = setup(`
      <ui-button data-component="UiButton" data-selectors='[["ui-button"]]'>
        <span data-pick data-owner="UiButton">Save</span>
      </ui-button>`);
    const ng: NgFacade = { ...fake.ng, getInputs: () => ({ bad: proxy, size: 'small' }) };

    const { text } = buildDescription(
      fake.pick(),
      deps({ ng, config: config({ context: () => ({ bad: proxy, lang: 'de' }) }) }),
    );

    expect(line(text, 'Inside')).toBe('Inside: UiButton <ui-button> · size=small');
    expect(line(text, 'Context')).toBe('Context: lang=de · viewport=1024×768');
  });

  it('accepts context objects without a prototype', () => {
    const { pick } = setup(`<a data-pick>Open</a>`);
    const context = (): Record<string, unknown> => Object.assign(Object.create(null), { lang: 'de', user: undefined });

    const { text } = buildDescription(pick(), deps({ config: config({ context }) }));

    expect(line(text, 'Context')).toBe('Context: lang=de · viewport=1024×768');
  });

  it('callbacks run through inContext', () => {
    const { pick } = setup(`<a data-pick>Open</a>`);
    let inside = false;
    let calls = 0;
    // A counting spy: `vi.fn` would drop the type parameter of `inContext`.
    const inContext: DescribeDeps['inContext'] = (fn) => {
      calls++;
      inside = true;
      try {
        return fn();
      } finally {
        inside = false;
      }
    };

    const { text } = buildDescription(
      pick(),
      deps({
        inContext,
        config: config({ textKeys: () => [inside ? 'in.context' : 'outside'], context: () => ({ inside }) }),
      }),
    );

    expect(calls).toBe(2);
    expect(line(text, 'Find')).toBe('Find: in.context');
    expect(line(text, 'Context')).toBe('Context: inside=true · viewport=1024×768');
  });

  it('uses every config option', () => {
    const { ng, pick, type } = setup(`
      <demo-widget data-component="Widget" data-app="src/app/widget/widget.ts:12">
        <div class="demo-widget__actions" data-owner="Widget"
          data-ng-source-location="src/app/widget/widget.html@o:120,l:4,c:2">
          <button data-pick ui-button data-component="UiButton" data-owner="Widget"
            data-selectors='[["button","ui-button",""]]'>Archive</button>
        </div>
      </demo-widget>`);
    const ticket = 'DEMO-' + '1234';

    const { text } = buildDescription(
      pick(),
      deps({
        ng,
        config: config({
          libraries: { 'ui-': 'ui-kit' },
          appPrefixes: ['demo-'],
          breakpoints: { md: 768 },
          redact: [/DEMO-\d{4}/],
          context: () => ({ ticket, lang: 'en' }),
          textKeys: () => ['widget.archive'],
        }),
        route: route({ path: '/widgets', pattern: 'widgets', pageType: type('Widget') }),
        viewport: () => ({ width: 1024, height: 768 }),
      }),
    );

    expect(text).toBe(
      [
        'Page: /widgets · route widgets → Widget (src/app/widget/widget.ts:12)',
        'Element: <button> "Archive"',
        'Inside: UiButton <button ui-button> (ui-kit)',
        'Declared in: Widget (src/app/widget/widget.ts:12)',
        'Template: src/app/widget/widget.html:5',
        'Find: widget.archive · .demo-widget__actions',
        'Context: ticket=«redacted» · lang=en · viewport=1024×768 (md)',
        'Note: sensitive values redacted',
      ].join('\n'),
    );
  });
});

describe('hoverLabel', () => {
  it('names the innermost library selector and the declaring component', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="src/app/widget.ts:12">
        <ui-link data-component="UiLink" data-owner="Widget" data-selectors='[["ui-link"]]'>
          <a data-pick="link" data-owner="UiLink">All</a>
        </ui-link>
      </demo-widget>
      <demo-page data-component="Page" data-app="src/app/page.ts:3">
        <button data-pick="button" mat-flat-button data-component="MatButton" data-owner="Page"
          data-selectors='[["button","mat-button",""],["button","mat-flat-button",""]]'>Save</button>
      </demo-page>
      <a data-pick="plain">Plain</a>`);
    const textKeys = vi.fn(() => ['x']);
    const context = vi.fn(() => ({}));
    const hoverDeps = { ng, config: config({ textKeys, context }) };

    expect(hoverLabel(pick('link'), hoverDeps)).toBe('ui-link in Widget');
    expect(hoverLabel(pick('button'), hoverDeps)).toBe('button mat-flat-button in Page');
    expect(hoverLabel(pick('plain'), hoverDeps)).toBe('a');
    expect(hoverLabel(pick('link'), { ...hoverDeps, ng: undefined })).toBe('a');
    expect(textKeys).not.toHaveBeenCalled();
    expect(context).not.toHaveBeenCalled();
  });
});
