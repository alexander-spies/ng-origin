import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOverlay } from './overlay';

type PopoverProto = {
  showPopover?: () => void;
  hidePopover?: () => void;
};

function part(name: string): HTMLElement {
  const root = document.querySelector('[data-ng-origin]') as HTMLElement;
  return root.shadowRoot!.querySelector(`[part=${name}]`) as HTMLElement;
}

function target(): HTMLElement {
  const el = document.createElement('a');
  document.body.appendChild(el);
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    left: 50,
    top: 60,
    width: 100,
    height: 20,
    right: 150,
    bottom: 80,
    x: 50,
    y: 60,
    toJSON: () => ({}),
  });
  return el;
}

// jsdom has no Popover API: emulate open state through an attribute and :popover-open.
function stubPopover(): { show: ReturnType<typeof vi.fn>; hide: ReturnType<typeof vi.fn> } {
  const proto = HTMLElement.prototype as unknown as PopoverProto;
  const show = vi.fn(function (this: HTMLElement) {
    this.setAttribute('data-open', '');
  });
  const hide = vi.fn(function (this: HTMLElement) {
    this.removeAttribute('data-open');
  });
  proto.showPopover = show;
  proto.hidePopover = hide;
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
    return s === ':popover-open' ? this.hasAttribute('data-open') : matches.call(this, s);
  });
  return { show, hide };
}

describe('createOverlay', () => {
  const proto = HTMLElement.prototype as unknown as PopoverProto;

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    delete proto.showPopover;
    delete proto.hidePopover;
  });

  it('builds the root with a shadow root and no pointer events', () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus();
    const overlay = createOverlay(document);
    overlay.showOutline(target(), 'a in Page');
    const roots = document.querySelectorAll('[data-ng-origin]');
    expect(roots).toHaveLength(1);
    expect((roots[0] as HTMLElement).style.pointerEvents).toBe('none');
    expect(part('label').textContent).toBe('a in Page');
    expect(part('outline').style.left).toBe('48px');
    expect(document.activeElement).toBe(button);
    overlay.destroy();
    expect(document.querySelector('[data-ng-origin]')).toBeNull();
  });

  it('falls back to fixed position without the popover API', () => {
    createOverlay(document).showOutline(target(), 'x');
    const root = document.querySelector('[data-ng-origin]') as HTMLElement;
    expect(root.style.position).toBe('fixed');
    expect(root.style.zIndex).toBe('2147483647');
  });

  it('re-raises only while a modal or another popover is open', () => {
    const { show, hide } = stubPopover();
    const overlay = createOverlay(document);
    overlay.showOutline(target(), 'a');
    expect(show).toHaveBeenCalledTimes(1);
    expect(hide).not.toHaveBeenCalled();
    overlay.showOutline(target(), 'b');
    expect(show).toHaveBeenCalledTimes(1);

    const original = document.querySelector.bind(document);
    vi.spyOn(document, 'querySelector').mockImplementation((selector: string) =>
      selector === ':modal' ? document.body : original(selector),
    );
    overlay.showOutline(target(), 'c');
    expect(hide).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(2);
    overlay.showToast('t');
    expect(hide).toHaveBeenCalledTimes(2);
    expect(show).toHaveBeenCalledTimes(3);
  });

  it('survives selector errors', () => {
    const { show, hide } = stubPopover();
    const overlay = createOverlay(document);
    overlay.showOutline(target(), 'a');
    vi.spyOn(document, 'querySelector').mockImplementation(() => {
      throw new SyntaxError('bad selector');
    });
    expect(() => overlay.showOutline(target(), 'b')).not.toThrow();
    expect(hide).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('toast hides after 2 s and restarts on a new toast', () => {
    vi.useFakeTimers();
    const overlay = createOverlay(document);
    overlay.showToast('one');
    vi.advanceTimersByTime(1500);
    overlay.showToast('two');
    expect(part('toast').textContent).toBe('two');
    vi.advanceTimersByTime(1999);
    expect(part('toast').style.display).not.toBe('none');
    vi.advanceTimersByTime(1);
    expect(part('toast').style.display).toBe('none');
  });

  it('hideOutline hides outline and label', () => {
    const overlay = createOverlay(document);
    overlay.showOutline(target(), 'a');
    expect(part('outline').style.display).not.toBe('none');
    overlay.hideOutline();
    expect(part('outline').style.display).toBe('none');
    expect(part('label').style.display).toBe('none');
  });

  it('keeps drawing with fallback styles when showPopover throws, and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failure = new DOMException('nope', 'InvalidStateError');
    proto.showPopover = () => {
      throw failure;
    };
    proto.hidePopover = vi.fn();
    const overlay = createOverlay(document);
    expect(() => overlay.showOutline(target(), 'a')).not.toThrow();
    expect(() => overlay.showToast('t')).not.toThrow();
    const root = document.querySelector('[data-ng-origin]') as HTMLElement;
    expect(root.style.getPropertyValue('z-index')).toBe('2147483647');
    expect(root.style.getPropertyValue('display')).toBe('block');
    expect(part('outline').style.display).toBe('block');
    expect(part('toast').style.display).toBe('block');
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'ng-origin: the overlay popover failed; using a fixed layer, which open dialogs may cover',
      failure,
    );
  });

  it('does not warn without the popover API', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    createOverlay(document).showOutline(target(), 'a');
    expect(warn).not.toHaveBeenCalled();
  });

  it('re-attaches a root the app removed', () => {
    const overlay = createOverlay(document);
    overlay.showOutline(target(), 'a');
    document.querySelector('[data-ng-origin]')!.remove();
    overlay.showOutline(target(), 'b');
    expect(document.querySelectorAll('[data-ng-origin]')).toHaveLength(1);
    expect(part('label').textContent).toBe('b');
  });

  it('shields the root from app CSS', () => {
    createOverlay(document).showOutline(target(), 'a');
    const css = (document.querySelector('[data-ng-origin]') as HTMLElement).style.cssText;
    expect(css).toContain('letter-spacing: initial !important');
    expect(css).toContain('opacity: 1');
  });

  it('scopes the shadow base style to the parts so the style element stays hidden', () => {
    createOverlay(document).showOutline(target(), 'a');
    const root = document.querySelector('[data-ng-origin]') as HTMLElement;
    const style = root.shadowRoot!.querySelector('style')!;
    expect(style.textContent).toBe('[part] { all: initial; }');
    expect(style.matches('[part]')).toBe(false);
    expect(root.shadowRoot!.querySelectorAll('[part]')).toHaveLength(3);
  });
});
