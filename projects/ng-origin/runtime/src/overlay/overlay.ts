import { OUTLINE_COLOR } from './colors';

export interface Overlay {
  showOutline(target: Element, label: string): void;
  hideOutline(): void;
  showToast(text: string): void;
  destroy(): void;
}

const TOAST_MS = 2000;
const LABEL_FLIP_TOP = 24;

interface Parts {
  root: HTMLElement;
  outline: HTMLElement;
  label: HTMLElement;
  toast: HTMLElement;
}

export function createOverlay(doc: Document): Overlay {
  let parts: Parts | undefined;
  let shown = false;
  let lastTarget: Element | undefined;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function build(): Parts {
    const root = doc.createElement('div');
    root.setAttribute('popover', 'manual');
    root.setAttribute('data-ng-origin', '');
    root.style.cssText =
      'position: fixed; inset: 0; margin: 0; padding: 0; border: 0; background: transparent; ' +
      'overflow: visible; width: 100vw; height: 100vh; max-width: none; max-height: none; ' +
      'color: inherit; pointer-events: none;';
    if (typeof root.showPopover !== 'function') {
      root.style.zIndex = '2147483647';
    }
    const shadow = root.attachShadow({ mode: 'open' });
    const make = (name: string, css: string): HTMLElement => {
      const el = doc.createElement('div');
      el.setAttribute('part', name);
      el.style.cssText = `display: none; position: fixed; pointer-events: none; ${css}`;
      shadow.appendChild(el);
      return el;
    };
    const outline = make('outline', `box-sizing: border-box; border: 2px solid ${OUTLINE_COLOR};`);
    const label = make(
      'label',
      'padding: 2px 6px; font: 12px/16px monospace; color: #fff; background: #1a1a1a; ' +
        'white-space: nowrap; max-width: 90vw; overflow: hidden; text-overflow: ellipsis;',
    );
    const toast = make(
      'toast',
      `right: 16px; bottom: 16px; padding: 8px 12px; font: 13px/18px monospace; color: #fff; ` +
        `background: #1a1a1a; border: 2px solid ${OUTLINE_COLOR};`,
    );
    doc.body.appendChild(root);
    return { root, outline, label, toast };
  }

  function needsRaise(root: HTMLElement): boolean {
    try {
      return doc.querySelector(':modal') !== null || [...doc.querySelectorAll(':popover-open')].some((e) => e !== root);
    } catch {
      return false;
    }
  }

  function ensureShown(p: Parts): void {
    if (typeof p.root.showPopover !== 'function') return;
    if (!shown) {
      shown = true;
      p.root.showPopover();
    }
  }

  function raiseIfNeeded(p: Parts): void {
    if (typeof p.root.showPopover !== 'function') return;
    if (needsRaise(p.root)) {
      p.root.hidePopover();
      p.root.showPopover();
    }
  }

  function prepare(): Parts {
    parts ??= build();
    return parts;
  }

  return {
    showOutline(target, text) {
      const p = prepare();
      const isNew = target !== lastTarget;
      lastTarget = target;
      if (!shown) ensureShown(p);
      else if (isNew) raiseIfNeeded(p);
      const rect = target.getBoundingClientRect();
      p.outline.style.display = 'block';
      p.outline.style.left = `${rect.left - 2}px`;
      p.outline.style.top = `${rect.top - 2}px`;
      p.outline.style.width = `${rect.width + 4}px`;
      p.outline.style.height = `${rect.height + 4}px`;
      p.label.textContent = text;
      p.label.style.display = 'block';
      p.label.style.left = `${Math.max(rect.left - 2, 0)}px`;
      if (rect.top < LABEL_FLIP_TOP) {
        p.label.style.top = `${rect.bottom + 4}px`;
      } else {
        p.label.style.top = `${rect.top - LABEL_FLIP_TOP}px`;
      }
    },
    hideOutline() {
      lastTarget = undefined;
      if (!parts) return;
      parts.outline.style.display = 'none';
      parts.label.style.display = 'none';
    },
    showToast(text) {
      const p = prepare();
      if (!shown) ensureShown(p);
      else raiseIfNeeded(p);
      p.toast.textContent = text;
      p.toast.style.display = 'block';
      if (toastTimer !== undefined) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastTimer = undefined;
        p.toast.style.display = 'none';
      }, TOAST_MS);
    },
    destroy() {
      if (toastTimer !== undefined) clearTimeout(toastTimer);
      toastTimer = undefined;
      parts?.root.remove();
      parts = undefined;
      shown = false;
      lastTarget = undefined;
    },
  };
}
