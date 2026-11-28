import { describe, expect, it } from 'vitest';
import { fakeNg } from '../../testing/fake-ng';
import { isAppComponent, resolveOrigin, type ComponentInfo, type OriginInfo } from './origin';

function setup(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  const pick = (id = 'pick'): Element => root.querySelector(`#${id}`) as Element;
  return { ...fakeNg(root), pick };
}

function names(infos: readonly ComponentInfo[]): string[] {
  return infos.map((info) => info.type.name);
}

function ids(elements: readonly Element[]): string[] {
  return elements.map((el) => el.id);
}

function origin(info: OriginInfo): { declaredIn?: string; chain: string[] } {
  return { declaredIn: info.declaredIn?.type.name, chain: names(info.chain) };
}

describe('resolveOrigin', () => {
  it('projected element', () => {
    const { ng, pick, type, instance } = setup(`
      <demo-page data-component="Page" data-app="page.ts:3">
        <demo-card-shell data-component="CardShell" data-app="card-shell.ts:5" data-owner="Page">
          <div class="demo-card-shell__body" data-owner="CardShell">
            <a id="pick" data-owner="Page">Open</a>
          </div>
        </demo-card-shell>
      </demo-page>`);

    const origin = resolveOrigin(pick(), ng, type('Page'));

    expect(origin.inside).toEqual([]);
    expect(origin.declaredIn?.instance).toBe(instance('Page'));
    expect(origin.projectedInto).not.toBe('cdk-overlay');
    expect((origin.projectedInto as ComponentInfo).instance).toBe(instance('CardShell'));
    expect(names(origin.chain)).toEqual(['Page']);
  });

  it('element in a library view', () => {
    const { ng, pick, type } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <ui-link id="link-host" data-component="UiLink" data-owner="Widget"
          data-selectors='[["ui-link"]]' data-inputs='{"link":"/x"}'>
          <a id="pick" data-owner="UiLink">All</a>
        </ui-link>
      </demo-widget>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(names(origin.inside)).toEqual(['UiLink']);
    expect(origin.declaredIn?.type).toBe(type('Widget'));
    expect(origin.projectedInto).toBeUndefined();

    const [link] = origin.inside;
    expect(link.host).toBe(pick('link-host'));
    expect(link.typeInfo.selectors).toEqual([['ui-link']]);
    expect(ng.getInputs(link.instance)).toEqual({ link: '/x' });
    expect(isAppComponent(link)).toBe(false);
    expect(origin.declaredIn?.typeInfo.debugInfo).toEqual({
      className: 'Widget',
      filePath: 'widget.ts',
      lineNumber: 12,
    });
    expect(isAppComponent(origin.declaredIn as ComponentInfo)).toBe(true);
  });

  it('library host itself', () => {
    const { ng, pick } = setup(`
      <demo-page data-component="Page" data-app="page.ts:3">
        <button id="pick" data-component="MatButton" data-owner="Page"
          data-selectors='[["button","mat-button",""]]'>Save</button>
      </demo-page>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(names(origin.inside)).toEqual(['MatButton']);
    expect(origin.inside[0].host).toBe(pick());
    expect(origin.declaredIn?.type.name).toBe('Page');
  });

  it('nested library levels', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <ui-card data-component="UiCard" data-owner="Widget">
          <mat-paginator data-component="MatPaginator" data-owner="UiCard">
            <button data-component="MatIconButton" data-owner="MatPaginator">
              <span id="pick" data-owner="MatIconButton">next</span>
            </button>
          </mat-paginator>
        </ui-card>
      </demo-widget>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(origin.inside.length).toBe(3);
    expect(names(origin.inside)).toEqual(['MatIconButton', 'MatPaginator', 'UiCard']);
    expect(origin.declaredIn?.type.name).toBe('Widget');
  });

  it('no projection', () => {
    const { ng, pick } = setup(`
      <demo-page data-component="Page" data-app="page.ts:3">
        <demo-widget data-component="Widget" data-app="widget.ts:12" data-owner="Page">
          <section data-owner="Widget">
            <a id="pick" data-owner="Widget">More</a>
          </section>
        </demo-widget>
      </demo-page>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(origin.declaredIn?.type.name).toBe('Widget');
    expect(origin.projectedInto).toBeUndefined();
  });

  it('cdk overlay', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12"></demo-widget>
      <div class="cdk-overlay-container">
        <div class="cdk-overlay-pane">
          <ui-card data-component="UiCard" data-owner="Widget">
            <a id="pick" data-owner="Widget">Archive</a>
          </ui-card>
        </div>
      </div>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(origin.projectedInto).toBe('cdk-overlay');
    expect(origin.declaredIn?.type.name).toBe('Widget');
  });

  it('chain to the page', () => {
    const { ng, pick, type } = setup(`
      <demo-app data-component="App" data-app="app.ts:9">
        <demo-item-details-page data-component="ItemDetailsPage" data-app="item-details-page.ts:14" data-owner="App">
          <demo-item-notes data-component="ItemNotes" data-app="item-notes.ts:11" data-owner="ItemDetailsPage">
            <ui-card data-component="UiCard" data-owner="ItemNotes">
              <demo-note-card data-component="NoteCard" data-app="note-card.ts:7" data-owner="UiCard">
                <p id="pick" data-owner="NoteCard">First note</p>
              </demo-note-card>
            </ui-card>
          </demo-item-notes>
        </demo-item-details-page>
      </demo-app>`);

    const toPage = resolveOrigin(pick(), ng, type('ItemDetailsPage'));
    expect(names(toPage.chain)).toEqual(['NoteCard', 'ItemNotes', 'ItemDetailsPage']);
    expect(toPage.chain[0]).toBe(toPage.declaredIn);

    const toRoot = resolveOrigin(pick(), ng, undefined);
    expect(names(toRoot.chain)).toEqual(['NoteCard', 'ItemNotes', 'ItemDetailsPage', 'App']);
  });

  // Angular's getOwningComponent returns null for the host of a component that no template declares, such as a
  // routed component; those hosts carry no data-owner here.
  it('chain crosses hosts that no template declares', () => {
    const { ng, pick, type } = setup(`
      <demo-root data-component="App" data-app="app.ts:9">
        <main data-owner="App">
          <demo-help-panel data-component="HelpPanel" data-app="help-panel.ts:7">
            <aside id="pick" data-owner="HelpPanel">Help</aside>
          </demo-help-panel>
          <ui-sidenav-content data-component="UiSidenavContent" data-owner="App">
            <div data-owner="UiSidenavContent">
              <demo-list-page data-component="ListPage" data-app="list-page.ts:5">
                <p id="list-text" data-owner="ListPage">Items</p>
              </demo-list-page>
            </div>
          </ui-sidenav-content>
        </main>
        <demo-page data-component="Page" data-app="page.ts:3">
          <p id="page-text" data-owner="Page">Text</p>
        </demo-page>
      </demo-root>`);

    // An outlet inside an element of the root template, with the page in another outlet.
    const outlet = resolveOrigin(pick(), ng, type('Page'));
    expect(origin(outlet)).toEqual({ declaredIn: 'HelpPanel', chain: ['HelpPanel', 'App'] });
    // An outlet projected into a library component: the library level is skipped.
    expect(names(resolveOrigin(pick('list-text'), ng, undefined).chain)).toEqual(['ListPage', 'App']);
    // An outlet at the top level of the root template, whose DOM parent is the root host.
    expect(names(resolveOrigin(pick('page-text'), ng, undefined).chain)).toEqual(['Page', 'App']);
    expect(names(resolveOrigin(pick('page-text'), ng, type('Page')).chain)).toEqual(['Page']);
  });

  it('anchor scope includes the library host', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <ui-link id="link-host" class="demo-widget__link" data-component="UiLink" data-owner="Widget">
          <span id="link-inner" data-owner="UiLink">
            <a id="pick" data-owner="UiLink">All</a>
          </span>
        </ui-link>
      </demo-widget>`);

    const { anchorScope } = resolveOrigin(pick(), ng, undefined);

    expect(ids(anchorScope)).toEqual(['pick', 'link-host']);
    expect(anchorScope.filter((el) => el.getAttribute('data-owner') === 'UiLink')).toEqual([pick()]);
  });

  it('anchor scope stops at other views', () => {
    const { ng, pick } = setup(`
      <demo-page data-component="Page" data-app="page.ts:3">
        <div id="page-div" data-owner="Page">
          <demo-widget id="widget-host" data-component="Widget" data-app="widget.ts:12" data-owner="Page">
            <section id="widget-section" data-owner="Widget">
              <demo-other id="other-host" data-component="Other" data-app="other.ts:4" data-owner="Widget">
                <div id="other-div" data-owner="Other">
                  <a id="pick" data-owner="Widget">Open</a>
                </div>
              </demo-other>
            </section>
          </demo-widget>
        </div>
      </demo-page>`);

    const { anchorScope } = resolveOrigin(pick(), ng, undefined);

    expect(ids(anchorScope)).toEqual(['pick', 'other-host', 'widget-section']);
    expect(anchorScope).not.toContain(pick('other-div'));
  });

  it('anchor scope crosses an open shadow root', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <ui-card id="card-host" data-component="UiCard" data-owner="Widget"></ui-card>
      </demo-widget>`;
    const cardHost = root.querySelector('#card-host') as Element;
    const shadow = cardHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div data-owner="UiCard"><a id="pick" data-owner="UiCard">More</a></div>';
    const { ng } = fakeNg(root);

    const origin = resolveOrigin(shadow.querySelector('#pick') as Element, ng, undefined);

    expect(names(origin.inside)).toEqual(['UiCard']);
    expect(origin.declaredIn?.type.name).toBe('Widget');
    expect(ids(origin.anchorScope)).toEqual(['pick', 'card-host']);
  });

  it('template location from same-owner ancestor', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <section id="own" data-owner="Widget" data-ng-source-location="widget.html@o:40,l:3,c:2">
          <ui-card data-component="UiCard" data-owner="Widget">
            <div data-owner="UiCard" data-ng-source-location="card.html@o:0,l:0,c:0">
              <span id="pick" data-owner="Widget">Note</span>
            </div>
            <i id="card-icon" data-owner="UiCard"></i>
          </ui-card>
        </section>
      </demo-widget>`);

    expect(resolveOrigin(pick(), ng, undefined).sourceLocation).toBe('widget.html@o:40,l:3,c:2');
    expect(resolveOrigin(pick('own'), ng, undefined).sourceLocation).toBe('widget.html@o:40,l:3,c:2');
    expect(resolveOrigin(pick('card-icon'), ng, undefined).sourceLocation).toBeUndefined();
  });

  it('unowned svg inside a library host resolves from the host', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <mat-icon id="icon-host" data-component="MatIcon" data-owner="Widget" data-selectors='[["mat-icon"]]'>
          <svg><path id="pick" d="M0 0h24v24H0z"></path></svg>
        </mat-icon>
      </demo-widget>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(names(origin.inside)).toEqual(['MatIcon']);
    expect(origin.declaredIn?.type.name).toBe('Widget');
    expect(origin.projectedInto).toBeUndefined();
    expect(ids(origin.anchorScope)).toEqual(['pick', 'icon-host']);
  });

  it('unowned [innerHTML] markup resolves from its rendered ancestor', () => {
    const { ng, pick, type } = setup(`
      <demo-page data-component="Page" data-app="page.ts:3">
        <demo-widget data-component="Widget" data-app="widget.ts:12" data-owner="Page">
          <div id="rich" data-owner="Widget" data-ng-source-location="widget.html@o:80,l:6,c:4">
            <p>Saved by <b id="pick">Admin</b></p>
          </div>
        </demo-widget>
      </demo-page>`);

    const origin = resolveOrigin(pick(), ng, type('Page'));

    expect(origin.inside).toEqual([]);
    expect(origin.declaredIn?.type.name).toBe('Widget');
    expect(origin.projectedInto).toBeUndefined();
    expect(names(origin.chain)).toEqual(['Widget', 'Page']);
    expect(origin.anchorScope[0]).toBe(pick());
    expect(ids(origin.anchorScope)).toEqual(['pick', 'rich']);
    expect(origin.sourceLocation).toBe('widget.html@o:80,l:6,c:4');
  });

  it('degrades without an Angular-rendered ancestor', () => {
    const { ng } = setup(`<demo-widget data-component="Widget" data-app="widget.ts:12"></demo-widget>`);
    const loose = document.createElement('div');
    loose.innerHTML = '<section><span id="pick">Saved</span></section>';
    const el = loose.querySelector('#pick') as Element;

    expect(resolveOrigin(el, ng, undefined)).toEqual({ inside: [], chain: [], anchorScope: [el] });
  });

  it('no projection without a declaring component', () => {
    const { ng, pick } = setup(`
      <demo-widget data-component="Widget" data-app="widget.ts:12">
        <ui-toast id="pick" data-component="UiToast">Saved</ui-toast>
      </demo-widget>`);

    const origin = resolveOrigin(pick(), ng, undefined);

    expect(names(origin.inside)).toEqual(['UiToast']);
    expect(origin.declaredIn).toBeUndefined();
    expect(origin.projectedInto).toBeUndefined();
    expect(origin.chain).toEqual([]);
    expect(ids(origin.anchorScope)).toEqual(['pick']);
  });

  it('stops on owner cycles between library components', () => {
    const { ng, pick } = setup(`
      <ui-a data-component="A" data-owner="B">
        <ui-b data-component="B" data-owner="A">
          <span id="pick" data-owner="A">x</span>
        </ui-b>
      </ui-a>`);

    expect(() => resolveOrigin(pick(), ng, undefined)).not.toThrow();
  });

  it('stops on owner cycles between app components', () => {
    const { ng, pick } = setup(`
      <demo-a data-component="A" data-app="a.ts:1" data-owner="B">
        <demo-b data-component="B" data-app="b.ts:1" data-owner="A">
          <span id="pick" data-owner="A">x</span>
        </demo-b>
      </demo-a>`);

    expect(() => resolveOrigin(pick(), ng, undefined)).not.toThrow();
  });
});
