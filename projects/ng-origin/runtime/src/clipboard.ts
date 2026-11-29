/**
 * Copies text to the clipboard: the async Clipboard API first, then a hidden
 * textarea with `execCommand('copy')`. Never rejects; resolves to `false` when
 * both ways fail, after one `console.warn` that names both errors.
 */
export async function copyText(text: string, doc: Document): Promise<boolean> {
  let clipboardError: unknown;
  try {
    const clipboard = doc.defaultView?.navigator.clipboard;
    if (!clipboard) {
      throw new Error('Clipboard API unavailable');
    }
    await clipboard.writeText(text);
    return true;
  } catch (error) {
    clipboardError = error;
  }

  let fallbackError: unknown;
  if (copyWithTextarea(text, doc, (error) => (fallbackError = error))) {
    return true;
  }
  console.warn('ng-origin: copy failed', { clipboardError, fallbackError });
  return false;
}

/**
 * The fallback. Every DOM call is inside a `try`: an error before the copy (the page refuses the text field, the
 * selection cannot be read) goes to `onError` and gives `false`; one while restoring focus and the selection is logged
 * and leaves the result as it was.
 */
function copyWithTextarea(text: string, doc: Document, onError: (error: unknown) => void): boolean {
  let active: Element | null = null;
  let selection: Selection | null = null;
  const ranges: Range[] = [];
  let textarea: HTMLTextAreaElement | undefined;
  let ok = false;
  try {
    active = doc.activeElement;
    selection = doc.defaultView?.getSelection() ?? null;
    for (let i = 0; selection && i < selection.rangeCount; i++) {
      ranges.push(selection.getRangeAt(i).cloneRange());
    }

    textarea = doc.createElement('textarea');
    textarea.readOnly = true;
    textarea.value = text;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.tabIndex = -1;
    textarea.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;pointer-events:none;';
    // Outside an open modal dialog everything is inert and cannot be selected.
    (modalDialog(doc) ?? doc.body).append(textarea);

    textarea.select();
    textarea.setSelectionRange(0, text.length);
    // execCommand is deprecated, but it is the only fallback without the Clipboard API.
    ok = doc.execCommand('copy');
    if (!ok) {
      onError(new Error("execCommand('copy') returned false"));
    }
  } catch (error) {
    onError(error);
    ok = false;
  } finally {
    try {
      textarea?.remove();
      if (active instanceof HTMLElement && active !== doc.body) {
        active.focus({ preventScroll: true });
      }
      if (selection) {
        selection.removeAllRanges();
        for (const range of ranges) {
          selection.addRange(range);
        }
      }
    } catch (error) {
      console.warn('ng-origin: could not restore focus and selection', error);
    }
  }
  return ok;
}

function modalDialog(doc: Document): Element | null {
  try {
    return doc.querySelector('dialog:modal');
  } catch {
    // A selector engine without `:modal`.
    return null;
  }
}
