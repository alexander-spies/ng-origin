import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NgOriginModifier } from './config';
import { gesture, installPicker, type PickerDeps, type PickMode } from './picker';

type Flags = { altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean };

function flags(keys: string): Flags {
  const held = keys.split('+');
  return {
    altKey: held.includes('Alt'),
    ctrlKey: held.includes('Ctrl'),
    shiftKey: held.includes('Shift'),
    metaKey: held.includes('Meta'),
  };
}

/** A pointer-generated mouse event: clicks count from 1, a `dblclick` is the second click. */
function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
  const detail = type === 'dblclick' ? 2 : 1;
  return new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, button: 0, detail, ...init });
}

function key(type: string, init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init });
}

/** A mouse event standing in for a pointer event of another pointer type (jsdom's MouseEvent has no pointerType). */
function withPointerType(event: MouseEvent, pointerType: string): MouseEvent {
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  return event;
}

/** Records the event types that reach app listeners on `target` (bubble phase, as the app would register them). */
function appListeners(target: EventTarget, types: readonly string[]): string[] {
  const seen: string[] = [];
  for (const type of types) {
    target.addEventListener(type, () => seen.push(type));
  }
  return seen;
}

function clickSequence(): string[] {
  return ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'dblclick'];
}

describe('gesture', () => {
  it.each<[string, NgOriginModifier, PickMode | null]>([
    ['Alt', 'alt', 'copy'],
    ['Alt+Shift', 'alt', 'append'],
    ['Ctrl+Shift', 'alt', null],
    ['Ctrl+Shift+Alt', 'alt', null],
    ['Meta+Alt', 'alt', null],
    ['Alt', 'ctrl-shift', null],
    ['Alt+Shift', 'ctrl-shift', null],
    ['Ctrl+Shift', 'ctrl-shift', 'copy'],
    ['Ctrl+Shift+Alt', 'ctrl-shift', 'append'],
    ['Meta+Alt', 'ctrl-shift', null],
    ['Meta+Ctrl+Shift', 'ctrl-shift', null],
    ['Alt+Ctrl', 'alt', null],
    ['Shift', 'alt', null],
    ['Ctrl', 'ctrl-shift', null],
    ['no key', 'alt', null],
  ])('%s with modifier %s gives %s', (keys, modifier, expected) => {
    expect(gesture(flags(keys), modifier)).toBe(expected);
  });

  it('forms no gesture for a modifier that the config check would have rejected', () => {
    expect(gesture(flags('Ctrl+Shift'), 'meta' as never)).toBeNull();
  });
});

describe('installPicker', () => {
  let el: HTMLButtonElement;
  let uninstall: (() => void) | undefined;

  function setup(modifier: NgOriginModifier = 'alt', overrides: Partial<PickerDeps> = {}) {
    const overlay = { showOutline: vi.fn(), hideOutline: vi.fn(), showToast: vi.fn(), destroy: vi.fn() };
    const pick = vi.fn<(target: Element, mode: PickMode) => void>();
    const label = vi.fn((target: Element) => `${target.localName} in Page`);
    const runOutside = vi.fn((fn: () => void) => fn());
    uninstall = installPicker({ win: window, modifier, overlay, label, pick, runOutside, ...overrides });
    return { overlay, pick, label, runOutside };
  }

  function altDown(): void {
    document.body.dispatchEvent(key('keydown', { key: 'Alt', altKey: true }));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // After the fake timers, so that they do not replace the stubs: a frame runs on the next timer tick.
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(() => callback(performance.now()), 0),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    el = document.createElement('button');
    el.textContent = 'Save';
    document.body.append(el);
  });

  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('passes plain clicks through', () => {
    const { pick } = setup();
    const seen = appListeners(el, clickSequence());
    const events = clickSequence().map((type) => mouse(type));

    for (const event of events) {
      el.dispatchEvent(event);
    }

    expect(seen).toEqual(clickSequence());
    expect(events.filter((event) => event.defaultPrevented)).toEqual([]);
    expect(pick).not.toHaveBeenCalled();
  });

  it('does not cancel Alt key events', () => {
    setup();
    const input = document.createElement('input');
    document.body.append(input);
    const seen = appListeners(input, ['keydown', 'keyup']);
    const events = [
      key('keydown', { key: 'Alt', altKey: true }),
      key('keydown', { key: 'l', altKey: true }),
      key('keyup', { key: 'l', altKey: true }),
      key('keyup', { key: 'Alt' }),
    ];

    for (const event of events) {
      input.dispatchEvent(event);
    }

    expect(seen).toEqual(['keydown', 'keydown', 'keyup', 'keyup']);
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false, false, false]);
  });

  it('picks on Alt pointerdown and swallows the click sequence', () => {
    const { pick } = setup();
    const seen = appListeners(el, clickSequence());
    const events = clickSequence().map((type) => mouse(type, { altKey: true }));

    for (const event of events) {
      el.dispatchEvent(event);
    }

    expect(pick).toHaveBeenCalledExactlyOnceWith(el, 'copy');
    expect(seen).toEqual([]);
    expect(events.filter((event) => !event.defaultPrevented).map((event) => event.type)).toEqual([]);
  });

  it('swallows the click after Alt is released', () => {
    setup();
    const seen = appListeners(el, ['pointerup', 'mouseup', 'click']);
    el.dispatchEvent(mouse('pointerdown', { altKey: true }));
    document.body.dispatchEvent(key('keyup', { key: 'Alt' }));
    const rest = [mouse('pointerup'), mouse('mouseup'), mouse('click')];

    for (const event of rest) {
      el.dispatchEvent(event);
    }

    expect(seen).toEqual([]);
    expect(rest.map((event) => event.defaultPrevented)).toEqual([true, true, true]);
  });

  it('lets keyboard and programmatic clicks pass during a pick', () => {
    setup();
    el.dispatchEvent(mouse('pointerdown', { altKey: true }));
    const clicks: MouseEvent[] = [];
    el.addEventListener('click', (e) => clicks.push(e));
    const keyboard = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 });

    el.dispatchEvent(keyboard);
    el.click();

    expect(clicks.map((e) => [e.detail, e.defaultPrevented])).toEqual([
      [0, false],
      [0, false],
    ]);
    expect(clicks[0]).toBe(keyboard);
  });

  it('still swallows the pointer clicks of the pick', () => {
    setup();
    el.dispatchEvent(mouse('pointerdown', { altKey: true }));
    const seen = appListeners(el, ['click', 'dblclick']);
    const click = mouse('click', { detail: 1 });
    const dblclick = mouse('dblclick', { detail: 2 });

    el.dispatchEvent(click);
    el.dispatchEvent(dblclick);

    expect(seen).toEqual([]);
    expect([click.defaultPrevented, dblclick.defaultPrevented]).toEqual([true, true]);
  });

  it('ends suppression on the next plain pointerdown', () => {
    const { pick } = setup();
    el.dispatchEvent(mouse('pointerdown', { altKey: true }));
    el.dispatchEvent(mouse('click', { altKey: true }));
    const seen = appListeners(el, ['pointerdown', 'click']);
    const down = mouse('pointerdown');
    const click = mouse('click');

    el.dispatchEvent(down);
    el.dispatchEvent(click);

    expect(seen).toEqual(['pointerdown', 'click']);
    expect([down.defaultPrevented, click.defaultPrevented]).toEqual([false, false]);
    expect(pick).toHaveBeenCalledOnce();
  });

  it('append gesture', () => {
    const { pick } = setup();
    const other = document.createElement('a');
    document.body.append(other);

    el.dispatchEvent(mouse('pointerdown', { altKey: true }));
    other.dispatchEvent(mouse('pointerdown', { altKey: true, shiftKey: true }));
    const click = mouse('click', { altKey: true, shiftKey: true });
    other.dispatchEvent(click);

    expect(pick.mock.calls).toEqual([
      [el, 'copy'],
      [other, 'append'],
    ]);
    expect(click.defaultPrevented).toBe(true);
  });

  it('ctrl-shift mode passes Alt clicks through', () => {
    const { pick } = setup('ctrl-shift');
    const seen = appListeners(el, ['pointerdown', 'click']);
    const down = mouse('pointerdown', { altKey: true });
    const click = mouse('click', { altKey: true });

    el.dispatchEvent(down);
    el.dispatchEvent(click);

    expect(seen).toEqual(['pointerdown', 'click']);
    expect([down.defaultPrevented, click.defaultPrevented]).toEqual([false, false]);
    expect(pick).not.toHaveBeenCalled();

    el.dispatchEvent(mouse('pointerdown', { ctrlKey: true, shiftKey: true }));
    el.dispatchEvent(mouse('pointerdown', { ctrlKey: true, shiftKey: true, altKey: true }));
    expect(pick.mock.calls).toEqual([
      [el, 'copy'],
      [el, 'append'],
    ]);
  });

  it.each([
    ['a secondary button', () => mouse('pointerdown', { altKey: true, button: 2 })],
    ['touch', () => withPointerType(mouse('pointerdown', { altKey: true }), 'touch')],
    ['a pen', () => withPointerType(mouse('pointerdown', { altKey: true }), 'pen')],
  ])('ignores %s', (_name, create) => {
    const { pick } = setup();
    const seen = appListeners(el, ['pointerdown']);
    const down = create();

    el.dispatchEvent(down);

    expect(pick).not.toHaveBeenCalled();
    expect(down.defaultPrevented).toBe(false);
    expect(seen).toEqual(['pointerdown']);
  });

  it('picks with a mouse pointer type', () => {
    const { pick } = setup();

    el.dispatchEvent(withPointerType(mouse('pointerdown', { altKey: true }), 'mouse'));

    expect(pick).toHaveBeenCalledExactlyOnceWith(el, 'copy');
  });

  it('picks the inner element of an open shadow root', () => {
    const { pick } = setup();
    const host = document.createElement('div');
    const inner = document.createElement('span');
    host.attachShadow({ mode: 'open' }).append(inner);
    document.body.append(host);

    inner.dispatchEvent(mouse('pointerdown', { altKey: true }));

    expect(pick).toHaveBeenCalledExactlyOnceWith(inner, 'copy');
  });

  it('does nothing without an element target', () => {
    const { pick } = setup();
    const down = mouse('pointerdown', { altKey: true });

    document.dispatchEvent(down);

    expect(pick).not.toHaveBeenCalled();
    expect(down.defaultPrevented).toBe(false);
  });

  it('logs a failing pick and still swallows the click', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('no block');
    setup('alt', {
      pick: () => {
        throw failure;
      },
    });
    const down = mouse('pointerdown', { altKey: true });
    const click = mouse('click', { altKey: true });

    el.dispatchEvent(down);
    el.dispatchEvent(click);

    expect(error).toHaveBeenCalledExactlyOnceWith('ng-origin: pick failed', failure);
    expect([down.defaultPrevented, click.defaultPrevented]).toEqual([true, true]);
  });

  it('shows a toast for a failing pick', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { overlay } = setup('alt', {
      pick: () => {
        throw new Error('no block');
      },
    });

    el.dispatchEvent(mouse('pointerdown', { altKey: true }));

    expect(overlay.showToast).toHaveBeenCalledExactlyOnceWith('ng-origin: pick failed, see console');
  });

  it('logs a toast that cannot be shown after a failing pick', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const toastFailure = new Error('no toast');
    const overlay = {
      showOutline: vi.fn(),
      hideOutline: vi.fn(),
      showToast: vi.fn(() => {
        throw toastFailure;
      }),
      destroy: vi.fn(),
    };
    setup('alt', {
      overlay,
      pick: () => {
        throw new Error('no block');
      },
    });
    const down = mouse('pointerdown', { altKey: true });

    expect(() => el.dispatchEvent(down)).not.toThrow();

    expect(error).toHaveBeenLastCalledWith('ng-origin: could not show the toast', toastFailure);
    expect(down.defaultPrevented).toBe(true);
  });

  it('outlines the resting target on Alt keydown', () => {
    const { overlay } = setup();
    el.dispatchEvent(mouse('pointermove'));
    vi.runAllTimers();
    expect(overlay.showOutline).not.toHaveBeenCalled();

    altDown();

    expect(overlay.showOutline).toHaveBeenCalledExactlyOnceWith(el, 'button in Page');
  });

  it('outlines on Alt pointermove in the next frame, once per new target', () => {
    const { overlay } = setup();
    const other = document.createElement('a');
    document.body.append(other);

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    expect(overlay.showOutline).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(overlay.showOutline).toHaveBeenCalledExactlyOnceWith(el, 'button in Page');

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(overlay.showOutline).toHaveBeenCalledOnce();

    // Several moves within one frame draw once, for the last target.
    other.dispatchEvent(mouse('pointermove', { altKey: true }));
    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    other.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(overlay.showOutline.mock.calls).toEqual([
      [el, 'button in Page'],
      [other, 'a in Page'],
    ]);
  });

  it('draws nothing without the modifier', () => {
    const { overlay, label } = setup();

    el.dispatchEvent(mouse('pointermove'));
    document.dispatchEvent(new Event('scroll'));
    document.body.dispatchEvent(key('keydown', { key: 'a' }));
    vi.runAllTimers();

    expect(overlay.showOutline).not.toHaveBeenCalled();
    expect(label).not.toHaveBeenCalled();
  });

  it('drops a pending frame when Alt is released', () => {
    const { overlay } = setup();

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    document.body.dispatchEvent(key('keyup', { key: 'Alt' }));
    vi.runAllTimers();

    expect(overlay.showOutline).not.toHaveBeenCalled();
  });

  it('hides when a pointermove comes without the modifier', () => {
    const { overlay } = setup();
    altDown();
    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(overlay.showOutline).toHaveBeenCalledOnce();

    // The key release went elsewhere (for example into an iframe).
    el.dispatchEvent(mouse('pointermove'));

    expect(overlay.hideOutline).toHaveBeenCalledOnce();
  });

  it.each([
    ['Ctrl', { key: 'Control', altKey: true, ctrlKey: true }],
    ['Meta', { key: 'Meta', altKey: true, metaKey: true }],
  ])('hides when %s joins Alt and the keys no longer form the gesture', (_name, init) => {
    const { overlay } = setup();
    el.dispatchEvent(mouse('pointermove'));
    altDown();
    expect(overlay.showOutline).toHaveBeenCalledOnce();

    document.body.dispatchEvent(key('keydown', init));

    expect(overlay.hideOutline).toHaveBeenCalledOnce();
  });

  it('forgets a resting target that left the document', () => {
    const { overlay, label } = setup();
    el.dispatchEvent(mouse('pointermove'));
    el.remove();

    altDown();
    expect(overlay.showOutline).not.toHaveBeenCalled();
    expect(label).not.toHaveBeenCalled();

    // Forgotten, not just skipped: back in the document, it needs a new pointermove.
    document.body.append(el);
    altDown();
    expect(overlay.showOutline).not.toHaveBeenCalled();
    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(overlay.showOutline).toHaveBeenCalledExactlyOnceWith(el, 'button in Page');
  });

  it('does not draw a target that left the document before its frame', () => {
    const { overlay } = setup();

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    el.remove();
    vi.runAllTimers();

    expect(overlay.showOutline).not.toHaveBeenCalled();
  });

  it('hides instead of redrawing on scroll when the outlined element left the document', () => {
    const { overlay } = setup();
    el.dispatchEvent(mouse('pointermove'));
    altDown();
    expect(overlay.showOutline).toHaveBeenCalledOnce();

    el.remove();
    document.dispatchEvent(new Event('scroll'));
    vi.runAllTimers();

    expect(overlay.showOutline).toHaveBeenCalledOnce();
    expect(overlay.hideOutline).toHaveBeenCalledOnce();
  });

  it('falls back to the tag name when the label fails', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { overlay } = setup('alt', {
      label: () => {
        throw new Error('no label');
      },
    });
    el.dispatchEvent(mouse('pointermove'));

    altDown();

    expect(overlay.showOutline).toHaveBeenCalledExactlyOnceWith(el, 'button');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('redraws the outline on scroll', () => {
    const { overlay } = setup();
    el.dispatchEvent(mouse('pointermove'));
    altDown();
    expect(overlay.showOutline).toHaveBeenCalledOnce();

    document.dispatchEvent(new Event('scroll'));
    expect(overlay.showOutline).toHaveBeenCalledOnce();
    vi.runAllTimers();

    expect(overlay.showOutline.mock.calls).toEqual([
      [el, 'button in Page'],
      [el, 'button in Page'],
    ]);
  });

  it('hides on Alt release, mouseout to null and blur', () => {
    const { overlay } = setup();
    const input = document.createElement('input');
    document.body.append(input);
    const shown = () => overlay.showOutline.mock.calls.length;
    const hidden = () => overlay.hideOutline.mock.calls.length;

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(shown()).toBe(1);

    document.body.dispatchEvent(key('keyup', { key: 'Alt' }));
    expect(hidden()).toBe(1);

    altDown();
    expect(shown()).toBe(2);
    el.dispatchEvent(mouse('mouseout', { altKey: true, relatedTarget: document.body }));
    expect(hidden()).toBe(1);
    el.dispatchEvent(mouse('mouseout', { altKey: true, relatedTarget: null }));
    expect(hidden()).toBe(2);
    // The pointer is outside the document: there is no resting target to outline.
    altDown();
    expect(shown()).toBe(2);

    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(shown()).toBe(3);
    // Focus moving between elements is no window blur.
    input.dispatchEvent(new FocusEvent('blur'));
    expect(hidden()).toBe(2);
    window.dispatchEvent(new FocusEvent('blur'));
    expect(hidden()).toBe(3);

    // Back in the window, holding Alt is not enough: only an Alt keydown shows the outline again.
    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    vi.runAllTimers();
    expect(shown()).toBe(3);
    altDown();
    expect(shown()).toBe(4);
  });

  it('uninstall removes every listener', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { overlay, pick } = setup();
    expect(add).toHaveBeenCalledTimes(13);

    uninstall?.();
    uninstall = undefined;

    expect(remove.mock.calls).toEqual(add.mock.calls);
    const down = mouse('pointerdown', { altKey: true });
    el.dispatchEvent(down);
    el.dispatchEvent(mouse('pointermove', { altKey: true }));
    altDown();
    vi.runAllTimers();
    expect(pick).not.toHaveBeenCalled();
    expect(down.defaultPrevented).toBe(false);
    expect(overlay.showOutline).not.toHaveBeenCalled();
  });

  it('registers through runOutside', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const runOutside = vi.fn<(fn: () => void) => void>();
    setup('alt', { runOutside });
    expect(runOutside).toHaveBeenCalledOnce();
    expect(add).not.toHaveBeenCalled();

    runOutside.mock.calls[0][0]();

    const capture = { capture: true };
    expect(add.mock.calls.map(([type, , options]) => [type, options])).toEqual([
      ['pointerdown', capture],
      ['pointerup', capture],
      ['mousedown', capture],
      ['mouseup', capture],
      ['click', capture],
      ['auxclick', capture],
      ['dblclick', capture],
      ['pointermove', capture],
      ['keydown', capture],
      ['keyup', capture],
      ['mouseout', capture],
      ['blur', capture],
      ['scroll', { capture: true, passive: true }],
    ]);
  });
});
