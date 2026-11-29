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
  let fallbackWarned = false;

  function build(): Parts {
    const root = doc.createElement('div');
    root.setAttribute('popover', 'manual');
    root.setAttribute('data-ng-origin', '');
    // `all: initial` shields the root from app CSS; every property we rely on is then
    // re-declared with !important. `display` is managed in setVisible().
    root.style.cssText =
      'all: initial !important; position: fixed !important; inset: 0 !important; ' +
      'margin: 0 !important; padding: 0 !important; border: 0 !important; ' +
      'background: transparent !important; overflow: visible !important; ' +
      'width: 100vw !important; height: 100vh !important; max-width: none !important; ' +
      'max-height: none !important; pointer-events: none !important; visibility: visible !important; ' +
      'opacity: 1 !important; transform: none !important; display: none !important;';
    if (typeof root.showPopover !== 'function') {
      useFallback(root);
    }
    const shadow = root.attachShadow({ mode: 'open' });
    const base = doc.createElement('style');
    base.textContent = '[part] { all: initial; }';
    shadow.appendChild(base);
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

  // Closed popovers must stay hidden, but `all: initial` would override the UA's display:none,
  // so display is set explicitly: block while open (or in fallback mode), none otherwise.
  function setVisible(root: HTMLElement, visible: boolean): void {
    root.style.setProperty('display', visible ? 'block' : 'none', 'important');
  }

  // Used when the Popover API is missing or a popover call threw: draw as a plain fixed layer.
  function useFallback(root: HTMLElement): void {
    root.style.setProperty('z-index', '2147483647', 'important');
    setVisible(root, true);
  }

  function isOpen(root: HTMLElement): boolean {
    try {
      return root.matches(':popover-open');
    } catch {
      return shown;
    }
  }

  // Popover calls throw InvalidStateError for detached or already-open roots; picking must
  // never break because of that, so every call is guarded.
  function ensureOpen(p: Parts, mayRaise: boolean): void {
    const root = p.root;
    if (!root.isConnected) {
      if (!doc.body) return;
      doc.body.appendChild(root);
      shown = false;
    }
    if (typeof root.showPopover !== 'function') {
      useFallback(root);
      return;
    }
    try {
      if (!isOpen(root)) {
        root.showPopover();
        shown = true;
      } else if (mayRaise && needsRaise(root)) {
        root.hidePopover();
        root.showPopover();
      }
      setVisible(root, true);
    } catch (error) {
      shown = false;
      if (!fallbackWarned) {
        fallbackWarned = true;
        console.warn('ng-origin: the overlay popover failed; using a fixed layer, which open dialogs may cover', error);
      }
      useFallback(root);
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
      ensureOpen(p, isNew);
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
      ensureOpen(p, true);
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
