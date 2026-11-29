import { describe, expect, it } from 'vitest';
import type { ElementInfo } from '../element';
import { type BlockData, formatBlock } from './block';

const NOTE = 'Note: sensitive values redacted';

function base(overrides: Partial<BlockData> = {}): BlockData {
  return {
    page: { path: '/', query: '' },
    outlets: [],
    element: element(),
    inside: [],
    insideInputs: [],
    renderedInOverlay: false,
    find: { keys: [] },
    chain: [],
    context: [],
    viewport: { width: 1920, height: 1080 },
    sensitive: false,
    ...overrides,
  };
}

function element(overrides: Partial<ElementInfo> = {}): ElementInfo {
  return { tag: 'div', attributes: [], sensitive: false, ...overrides };
}

function withInputs(insideInputs: BlockData['insideInputs']): BlockData {
  return base({ inside: [{ name: 'UiX <ui-x>', package: 'ui-kit' }], insideInputs });
}

function labels(block: string): string[] {
  return block.split('\n').map((line) => line.split(': ')[0]);
}

function line(block: string, label: string): string | undefined {
  return block.split('\n').find((l) => l.startsWith(`${label}: `));
}

function lastLine(block: string): string {
  const lines = block.split('\n');
  return lines[lines.length - 1];
}

describe('formatBlock', () => {
  it('orders lines and omits empty ones', () => {
    const full = base({
      page: {
        path: '/items/42',
        query: 'tab=notes',
        pattern: 'items/:itemId',
        component: 'ItemPage (src/item-page.ts:3)',
      },
      outlets: [{ name: 'sidebar', component: 'HelpPanel (src/help/help-panel.ts:5)' }],
      element: element({ tag: 'a', text: 'Open', attributes: [['href', '/items/42/open']] }),
      inside: [{ name: 'UiLink <ui-link>', package: 'ui-kit' }],
      insideInputs: [['type', 'default']],
      declaredIn: 'Widget (src/widget.ts:12)',
      projectedInto: 'Shell (src/shell.ts:4)',
      template: 'src/widget.html:7',
      find: { keys: ['home.open'], classAnchor: 'demo-widget__link' },
      chain: ['Widget', 'ItemPage'],
      context: [['lang', 'de']],
    });
    expect(labels(formatBlock(full, []))).toEqual([
      'Page',
      'Outlet sidebar',
      'Element',
      'Inside',
      'Declared in',
      'Projected into',
      'Template',
      'Find',
      'Chain',
      'Context',
    ]);

    const minimal = formatBlock(base(), []);
    expect(labels(minimal)).toEqual(['Page', 'Element', 'Context']);
    expect(minimal).toBe('Page: /\nElement: <div>\nContext: viewport=1920×1080');
    expect(minimal).not.toContain('unknown');
  });

  it('Element line', () => {
    const data = base({
      element: element({ tag: 'a', text: 'Show all (57)', attributes: [['href', '/orders?sf=active']] }),
    });
    expect(line(formatBlock(data, []), 'Element')).toBe('Element: <a> "Show all (57)" · href=/orders?sf=active');
  });

  it('cuts href at 80', () => {
    const href = '/demo-path'.repeat(12);
    expect(href).toHaveLength(120);
    const data = base({ element: element({ tag: 'a', attributes: [['href', href]] }) });
    expect(line(formatBlock(data, []), 'Element')).toBe(`Element: <a> · href=${href.slice(0, 80)}…`);
  });

  it('cuts element text and every attribute value at 80', () => {
    const text = 'Save the demo '.repeat(10);
    const title = 'demo title '.repeat(10).trim();
    const testid = 'demo-test-id-'.repeat(7);
    const short = 'x'.repeat(80);
    const data = base({
      element: element({
        tag: 'button',
        text,
        attributes: [
          ['name', short],
          ['title', title],
          ['data-testid', testid],
        ],
      }),
    });
    expect(line(formatBlock(data, []), 'Element')).toBe(
      `Element: <button> "${text.slice(0, 80)}…" · name=${short} · title=${title.slice(0, 80)}… · data-testid=${testid.slice(0, 80)}…`,
    );
  });

  it('Page line', () => {
    const page = {
      path: '/items/42/details/notes',
      query: '',
      pattern: 'items/:itemId/details/:tab',
      component: 'ItemDetailsPage (src/items/item-details-page.ts:12)',
    };
    expect(line(formatBlock(base({ page }), []), 'Page')).toBe(
      'Page: /items/42/details/notes · route items/:itemId/details/:tab → ItemDetailsPage (src/items/item-details-page.ts:12)',
    );

    const query = 'sort=name&'.repeat(10);
    expect(query).toHaveLength(100);
    expect(line(formatBlock(base({ page: { path: '/items', query } }), []), 'Page')).toBe(
      `Page: /items?${query.slice(0, 80)}…`,
    );

    const noPattern = formatBlock(base({ page: { path: '/items', query: 'a=1', component: 'ItemsPage' } }), []);
    expect(line(noPattern, 'Page')).toBe('Page: /items?a=1 → ItemsPage');
  });

  it('Page line with a router that could not be read', () => {
    const page = { path: '/items/7', query: 'tab=notes', routeError: 'no  router\nstate' };
    expect(line(formatBlock(base({ page }), []), 'Page')).toBe(
      'Page: /items/7?tab=notes · route (failed: no router state)',
    );
  });

  it('Outlet line', () => {
    const block = formatBlock(
      base({
        outlets: [
          { name: 'sidebar', component: 'HelpPanel (src/help/help-panel.ts:5)' },
          { name: 'popup', component: 'Dialog (src/dialog.ts:2)' },
        ],
      }),
      [],
    );
    expect(block.split('\n').slice(0, 3)).toEqual([
      'Page: /',
      'Outlet sidebar: HelpPanel (src/help/help-panel.ts:5)',
      'Outlet popup: Dialog (src/dialog.ts:2)',
    ]);
  });

  it('Inside line with inputs', () => {
    const data = base({
      inside: [{ name: 'UiLink <ui-link>', package: 'ui-kit' }],
      insideInputs: [
        ['link', '/orders?cl=ALL'],
        ['type', 'default'],
        ['disabled', false],
      ],
    });
    expect(line(formatBlock(data, []), 'Inside')).toBe(
      'Inside: UiLink <ui-link> (ui-kit) · link=/orders?cl=ALL · type=default',
    );
  });

  describe('input rules', () => {
    it('skips empty, function and unrenderable values', () => {
      const circular: Record<string, unknown> = {};
      circular['self'] = circular;
      const data = withInputs([
        ['a', undefined],
        ['b', null],
        ['c', ''],
        ['d', false],
        ['e', []],
        ['f', {}],
        ['g', () => 1],
        ['h', circular],
        ['i', 0],
        ['j', { id: 3 }],
      ]);
      expect(line(formatBlock(data, []), 'Inside')).toBe('Inside: UiX <ui-x> (ui-kit) · i=0 · j={"id":3}');
    });

    it('shows 6 of 8 valid inputs', () => {
      const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`i${n}`, `v${n}`] as const);
      const data = withInputs([['skipped', null], ...eight]);
      expect(line(formatBlock(data, []), 'Inside')).toBe(
        'Inside: UiX <ui-x> (ui-kit) · i1=v1 · i2=v2 · i3=v3 · i4=v4 · i5=v5 · i6=v6',
      );
    });

    it('cuts a value at 60', () => {
      const value = '/demo-page'.repeat(7);
      expect(value).toHaveLength(70);
      expect(line(formatBlock(withInputs([['link', value]]), []), 'Inside')).toBe(
        `Inside: UiX <ui-x> (ui-kit) · link=${value.slice(0, 60)}…`,
      );
    });
  });

  it('nested names share a package once', () => {
    const data = base({
      inside: [
        { name: 'MatIconButton <button mat-icon-button>', package: '@angular/material' },
        { name: 'MatPaginator <mat-paginator>', package: '@angular/material' },
      ],
    });
    expect(line(formatBlock(data, []), 'Inside')).toBe(
      'Inside: MatIconButton <button mat-icon-button> in MatPaginator <mat-paginator> (@angular/material)',
    );
  });

  it('three levels', () => {
    const data = base({
      inside: [
        { name: 'A <ui-a>', package: 'ui-kit' },
        { name: 'B <ui-b>', package: 'ui-kit' },
        { name: 'C <ui-c>', package: 'ui-kit' },
      ],
      insideInputs: [['size', 2]],
    });
    expect(line(formatBlock(data, []), 'Inside')).toBe('Inside: A <ui-a> in B <ui-b> (ui-kit) in … · size=2');
  });

  it('different packages', () => {
    const inside = (...levels: BlockData['inside']) => line(formatBlock(base({ inside: levels }), []), 'Inside');
    expect(inside({ name: 'A <ui-a>', package: 'ui-kit' }, { name: 'B <x-b>', package: 'x-lib' })).toBe(
      'Inside: A <ui-a> (ui-kit) in B <x-b> (x-lib)',
    );
    expect(inside({ name: 'A <ui-a>', package: 'ui-kit' }, { name: 'B <x-b>' })).toBe(
      'Inside: A <ui-a> (ui-kit) in B <x-b>',
    );
    expect(inside({ name: 'A <x-a>' }, { name: 'B <ui-b>', package: 'ui-kit' })).toBe(
      'Inside: A <x-a> in B <ui-b> (ui-kit)',
    );
    expect(inside({ name: 'A <x-a>' })).toBe('Inside: A <x-a>');
  });

  it('overlay', () => {
    const data = base({
      declaredIn: 'Widget (src/widget.ts:12)',
      projectedInto: 'Shell (src/shell.ts:4)',
      renderedInOverlay: true,
      template: 'src/widget.html:7',
    });
    const block = formatBlock(data, []);
    expect(labels(block)).toEqual(['Page', 'Element', 'Declared in', 'Rendered in', 'Template', 'Context']);
    expect(line(block, 'Rendered in')).toBe('Rendered in: CDK overlay');
    expect(line(block, 'Projected into')).toBeUndefined();
  });

  it('skips input and context values that throw when inspected', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const block = formatBlock(
      base({
        inside: [{ name: 'UiX <ui-x>', package: 'ui-kit' }],
        insideInputs: [
          ['bad', proxy],
          ['size', 'small'],
        ],
        context: [
          ['bad', proxy],
          ['lang', 'de'],
        ],
      }),
      [],
    );
    expect(line(block, 'Inside')).toBe('Inside: UiX <ui-x> (ui-kit) · size=small');
    expect(line(block, 'Context')).toBe('Context: lang=de · viewport=1920×1080');
  });

  it('Find line', () => {
    const find = (data: BlockData['find']) => line(formatBlock(base({ find: data }), []), 'Find');
    expect(find({ keys: ['a.b', 'c.d', 'e.f', 'g.h'], classAnchor: 'demo-x', cypress: 'x', testid: 'y' })).toBe(
      'Find: a.b · c.d · e.f · .demo-x · data-cypress=x · data-testid=y',
    );
    expect(find({ keys: { failed: 'TranslateService missing' }, classAnchor: 'demo-x' })).toBe(
      'Find: (failed: TranslateService missing) · .demo-x',
    );
    expect(find({ keys: [] })).toBeUndefined();
  });

  it('Chain line', () => {
    const chain = (names: string[]) => line(formatBlock(base({ chain: names }), []), 'Chain');
    expect(chain(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])).toBe('Chain: A > B > C > … > F > G > H');
    expect(chain(['A', 'B', 'C', 'D', 'E', 'F'])).toBe('Chain: A > B > C > D > E > F');
    expect(chain(['A'])).toBeUndefined();
  });

  it('Context line', () => {
    const data = base({
      context: [
        ['lang', 'de'],
        ['role', 'ADMIN'],
        ['lightTouch', false],
        ['x', undefined],
      ],
      viewport: { width: 1920, height: 1080, breakpoint: 'xl' },
    });
    expect(line(formatBlock(data, []), 'Context')).toBe(
      'Context: lang=de · role=ADMIN · lightTouch=false · viewport=1920×1080 (xl)',
    );

    const failed = base({ context: { failed: 'no user' } });
    expect(line(formatBlock(failed, []), 'Context')).toBe('Context: (failed: no user) · viewport=1920×1080');

    const values = base({
      context: [
        ['fn', () => 1],
        ['map', new Map()],
        ['ids', [1, 2]],
      ],
    });
    expect(line(formatBlock(values, []), 'Context')).toBe('Context: ids=[1,2] · viewport=1920×1080');
  });

  it('redacts before truncation', () => {
    const jwt = 'ey' + 'JhbGciOiJIUzI1NiJ9' + '.' + 'ey' + 'JzdWIiOiIxIn0' + '.abc123def456';
    const prefix = '/demo-page'.repeat(6) + '?xy=1&tok=';
    expect(prefix).toHaveLength(70);
    const block = formatBlock(base({ element: element({ tag: 'a', attributes: [['href', prefix + jwt]] }) }), []);
    expect(line(block, 'Element')).toBe(`Element: <a> · href=${prefix}«redacted»`);
    expect(block).not.toContain('eyJ');
    expect(lastLine(block)).toBe(NOTE);
  });

  it('configured pattern and note', () => {
    const block = formatBlock(base({ element: element({ attributes: [['title', 'DEMO-1234']] }) }), [/DEMO-\d{4}/]);
    expect(line(block, 'Element')).toBe('Element: <div> · title=«redacted»');
    expect(lastLine(block)).toBe(NOTE);
  });

  it('redacts each finished line once more', () => {
    const block = formatBlock(base({ context: [['role', 'ADMIN']] }), [/role=ADMIN/]);
    expect(line(block, 'Context')).toBe('Context: «redacted» · viewport=1920×1080');
    expect(lastLine(block)).toBe(NOTE);
  });

  it('keeps the line count when a configured pattern with \\s could reach across a line break', () => {
    const data = base({ element: element({ attributes: [['title', 'Sign in with Bearer']] }) });
    const block = formatBlock(data, [/Bearer\s+\S+/]);
    expect(block.split('\n')).toEqual([
      'Page: /',
      'Element: <div> · title=Sign in with Bearer',
      'Context: viewport=1920×1080',
    ]);
  });

  it('sensitive element adds the note', () => {
    const password = element({ tag: 'input', attributes: [['type', 'password']], sensitive: true });
    const block = formatBlock(base({ element: password }), []);
    expect(labels(block)).toEqual(['Page', 'Element', 'Context', 'Note']);
    expect(lastLine(block)).toBe(NOTE);
    expect(lastLine(formatBlock(base({ sensitive: true }), []))).toBe(NOTE);
  });

  it('no note without sensitivity or redaction', () => {
    const data = base({
      element: element({ tag: 'a', text: 'Show all (57)', attributes: [['href', '/orders?sf=active']] }),
      inside: [{ name: 'UiLink <ui-link>', package: 'ui-kit' }],
      find: { keys: ['home.actions.viewAll'], classAnchor: 'demo-dashboard-widget__header-title-link--active' },
      chain: ['OrderHistoryOverviewWidgetComponent', 'DashboardPage'],
    });
    const block = formatBlock(data, [/DEMO-\d{4}/]);
    expect(block).not.toContain('Note');
    expect(block).not.toContain('«redacted»');
  });

  it('leaves long names with digits alone', () => {
    const data = base({
      element: element({ tag: 'button', attributes: [['data-testid', 'checkoutStep2PaymentMethodSelector']] }),
      declaredIn: 'ApplicationStep2DetailsComponent (src/app/application-step2-details.ts:9)',
      find: {
        keys: ['auth.Oauth2CallbackHandlerPageComponent.title', 'i18n.I18nLanguageSwitcherMenuComponent.label'],
        testid: 'checkoutStep2PaymentMethodSelector',
      },
      chain: [
        'ApplicationStep2DetailsComponent',
        'Html5VideoPlayerControlsComponent',
        'B2bCustomerAccountOverviewComponent',
      ],
    });
    const block = formatBlock(data, []);
    expect(block).not.toContain('«redacted»');
    expect(block).not.toContain('Note');
    expect(line(block, 'Find')).toBe(
      'Find: auth.Oauth2CallbackHandlerPageComponent.title · i18n.I18nLanguageSwitcherMenuComponent.label · data-testid=checkoutStep2PaymentMethodSelector',
    );
  });

  it('keeps every value on one line', () => {
    const data = base({
      element: element({ attributes: [['title', 'a\nb']] }),
      inside: [{ name: 'UiX <ui-x>', package: 'ui-kit' }],
      insideInputs: [['label', 'x\ny']],
      context: [['note', 'p\nq']],
    });
    const block = formatBlock(data, []);
    expect(labels(block)).toEqual(['Page', 'Element', 'Inside', 'Context']);
    expect(line(block, 'Element')).toBe('Element: <div> · title=a b');
    expect(line(block, 'Inside')).toBe('Inside: UiX <ui-x> (ui-kit) · label=x y');
    expect(line(block, 'Context')).toBe('Context: note=p q · viewport=1920×1080');
  });
});
