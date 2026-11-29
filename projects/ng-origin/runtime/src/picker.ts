import type { NgOriginModifier } from './config';
import type { Overlay } from './overlay/overlay';

/** What a pick does with the block: copy it alone, or append it to the last copied text. */
export type PickMode = 'copy' | 'append';

/**
 * The pick gesture that the modifier flags of an event form, or null.
 *
 * - `alt`: Alt alone copies, Alt+Shift appends.
 * - `ctrl-shift`: Ctrl+Shift copies, Ctrl+Shift+Alt appends.
 *
 * Meta, or any other combination, forms no gesture.
 */
export function gesture(
  e: { altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean },
  modifier: NgOriginModifier,
): PickMode | null {
  if (e.metaKey) {
    return null;
  }
  switch (modifier) {
    case 'alt':
      if (!e.altKey || e.ctrlKey) {
        return null;
      }
      return e.shiftKey ? 'append' : 'copy';
    case 'ctrl-shift':
      if (!e.ctrlKey || !e.shiftKey) {
        return null;
      }
      return e.altKey ? 'append' : 'copy';
    default: {
      // A new modifier fails to compile here until it gets its case. At runtime the config check lets none through.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- only the type check matters
      const unhandled: never = modifier;
      return null;
    }
  }
}

/** What the picker needs. `start` supplies the real values; tests supply fakes. */
export interface PickerDeps {
  readonly win: Window;
  readonly modifier: NgOriginModifier;
  readonly overlay: Overlay;
  /** The hover label for an element. */
  readonly label: (el: Element) => string;
  /** Copies (or appends) the block for a picked element. */
  readonly pick: (el: Element, mode: PickMode) => void;
  /** Runs the listener registration, outside the Angular zone in zone-based apps. */
  readonly runOutside: (fn: () => void) => void;
}

/**
 * Listens on `win` in the capture phase, so that every handler runs before the app's listeners.
 *
 * - **Pick.** A primary mouse button `pointerdown` with the gesture held picks the element under the pointer. That
 *   `pointerdown` and the rest of the click (`pointerup`, `mousedown`, `mouseup`, `click`, `auxclick`, `dblclick`)
 *   are cancelled and stopped, also after the modifier is released, until the next `pointerdown` that is no pick.
 *   Clicks without a click count (keyboard activation, `el.click()`) always pass.
 * - **Hover.** While the gesture is held, the element under the pointer is outlined, at most once per frame. Pressing
 *   the modifier outlines the element under the resting pointer right away. Releasing it, a `keydown` whose keys no
 *   longer form the gesture (Ctrl or Meta joining Alt), the pointer leaving the document and a window blur hide the
 *   outline; after a blur, only a gesture `keydown` shows it again. An element that has left the document is forgotten
 *   and never outlined.
 * - **Pass-through.** Without the gesture, no handler changes an event. Key events are never changed.
 *
 * Returns a function that removes every listener.
 */
export function installPicker(deps: PickerDeps): () => void {
  const { win, modifier, overlay } = deps;
  // From a pick until the next pointerdown that is no pick: the rest of the picked click never reaches the app.
  let suppressing = false;
  // Set by a window blur: the outline then stays hidden until the modifier is pressed again in this window.
  let blocked = false;
  // The element under the pointer, from the last pointermove.
  let hovered: Element | null = null;
  // The element the outline shows, or null while it is hidden.
  let drawn: Element | null = null;
  let frame: number | undefined;
  let labelWarned = false;

  const cancel = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
  };

  const cancelFrame = (): void => {
    if (frame !== undefined) {
      win.cancelAnimationFrame(frame);
      frame = undefined;
    }
  };

  const draw = (target: Element): void => {
    cancelFrame();
    let text: string;
    try {
      text = deps.label(target);
    } catch (error) {
      if (!labelWarned) {
        labelWarned = true;
        console.warn('ng-origin: could not build the hover label', error);
      }
      text = target.localName;
    }
    overlay.showOutline(target, text);
    drawn = target;
  };

  /** The element under the resting pointer, or null. One that has left the document is forgotten. */
  const restingTarget = (): Element | null => {
    if (hovered !== null && !hovered.isConnected) {
      hovered = null;
    }
    return hovered;
  };

  const requestDraw = (): void => {
    frame ??= win.requestAnimationFrame(() => {
      frame = undefined;
      const target = restingTarget();
      if (target === null) {
        hide();
      } else if (!blocked) {
        draw(target);
      }
    });
  };

  const hide = (): void => {
    if (drawn === null && frame === undefined) {
      return;
    }
    cancelFrame();
    drawn = null;
    overlay.hideOutline();
  };

  const onPointerDown = (e: PointerEvent): void => {
    const mode = gesture(e, modifier);
    const target = targetOf(e);
    if (mode === null || target === null || e.button !== 0 || e.pointerType === 'touch' || e.pointerType === 'pen') {
      suppressing = false;
      return;
    }
    cancel(e);
    suppressing = true;
    try {
      deps.pick(target, mode);
    } catch (error) {
      console.error('ng-origin: pick failed', error);
      try {
        overlay.showToast('ng-origin: pick failed, see console');
      } catch (toastError) {
        console.error('ng-origin: could not show the toast', toastError);
      }
    }
  };

  const onRestOfClick = (e: Event): void => {
    if (suppressing) {
      cancel(e);
    }
  };

  const onClick = (e: MouseEvent): void => {
    // Keyboard activation and `el.click()` have no click count (`detail` 0): they are no part of the picked click.
    if (suppressing && e.detail > 0) {
      cancel(e);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    hovered = targetOf(e);
    if (hovered === null || gesture(e, modifier) === null) {
      // Also covers a modifier release that this window did not see (for example inside an iframe).
      hide();
    } else if (!blocked && hovered !== drawn) {
      requestDraw();
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (gesture(e, modifier) === null) {
      // For example Ctrl or Meta pressed while Alt is held: the keys no longer form the gesture.
      hide();
      return;
    }
    blocked = false;
    const target = restingTarget();
    if (target === null) {
      hide();
    } else if (target !== drawn) {
      draw(target);
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (gesture(e, modifier) === null) {
      hide();
    }
  };

  const onMouseOut = (e: MouseEvent): void => {
    // No related target: the pointer left the document.
    if (e.relatedTarget === null) {
      hovered = null;
      hide();
    }
  };

  const onBlur = (e: FocusEvent): void => {
    // In the capture phase this also sees every element blur; only the window's own (target is the listening window)
    // counts.
    if (e.target === e.currentTarget) {
      blocked = true;
      hide();
    }
  };

  const onScroll = (): void => {
    if (drawn !== null) {
      requestDraw();
    }
  };

  const listeners: [type: string, listener: EventListener, options: AddEventListenerOptions][] = [];
  const on = <K extends keyof WindowEventMap>(type: K, listener: (e: WindowEventMap[K]) => void): void => {
    listeners.push([type, listener as EventListener, { capture: true }]);
  };
  on('pointerdown', onPointerDown);
  on('pointerup', onRestOfClick);
  on('mousedown', onRestOfClick);
  on('mouseup', onRestOfClick);
  on('click', onClick);
  on('auxclick', onClick);
  on('dblclick', onClick);
  on('pointermove', onPointerMove);
  on('keydown', onKeyDown);
  on('keyup', onKeyUp);
  on('mouseout', onMouseOut);
  on('blur', onBlur);
  listeners.push(['scroll', onScroll, { capture: true, passive: true }]);

  deps.runOutside(() => {
    for (const [type, listener, options] of listeners) {
      win.addEventListener(type, listener, options);
    }
  });

  return () => {
    for (const [type, listener, options] of listeners) {
      win.removeEventListener(type, listener, options);
    }
    hide();
  };
}

/** The element an event started on: the first node of its composed path (inside open shadow roots), else its target. */
function targetOf(e: Event): Element | null {
  const first = e.composedPath()[0];
  if (first instanceof Element) {
    return first;
  }
  return e.target instanceof Element ? e.target : null;
}
