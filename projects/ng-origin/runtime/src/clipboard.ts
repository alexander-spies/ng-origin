/**
 * Copies text to the clipboard: the async Clipboard API first, then a hidden
 * textarea with `execCommand('copy')`. Never throws; resolves to `false` when
 * both ways fail.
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

function copyWithTextarea(text: string, doc: Document, onError: (error: unknown) => void): boolean {
  const view = doc.defaultView;
  const active = doc.activeElement;
  const selection = view?.getSelection() ?? null;
  const ranges: Range[] = [];
  for (let i = 0; selection && i < selection.rangeCount; i++) {
    ranges.push(selection.getRangeAt(i).cloneRange());
  }

  const textarea = doc.createElement('textarea');
  textarea.readOnly = true;
  textarea.value = text;
  textarea.setAttribute('aria-hidden', 'true');
  textarea.tabIndex = -1;
  textarea.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;pointer-events:none;';

  // Outside an open modal dialog everything is inert and cannot be selected.
  let host: Element | null = null;
  try {
    host = doc.querySelector('dialog:modal');
  } catch {
    host = null;
  }
  (host ?? doc.body).append(textarea);

  let ok = false;
  try {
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
    textarea.remove();
    if (active instanceof HTMLElement && active !== doc.body) {
      active.focus({ preventScroll: true });
    }
    if (selection) {
      selection.removeAllRanges();
      for (const range of ranges) {
        selection.addRange(range);
      }
    }
  }
  return ok;
}
