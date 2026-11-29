import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

function raise(error: Error): never {
  throw error;
}

describe('copyText', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
    delete (navigator as unknown as Record<string, unknown>)['clipboard'];
    delete (document as unknown as Record<string, unknown>)['execCommand'];
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('uses writeText first', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard({ writeText });
    document.execCommand = vi.fn(() => true);

    expect(await copyText('hello', document)).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(document.execCommand).not.toHaveBeenCalled();
  });

  it.each([
    ['rejects', () => setClipboard({ writeText: () => Promise.reject(new Error('denied')) })],
    ['is missing', () => setClipboard(undefined)],
  ])('falls back to a textarea when writeText %s', async (_name, arrange) => {
    arrange();
    let valueDuring: string | undefined;
    document.execCommand = vi.fn(() => {
      valueDuring = document.querySelector('textarea')?.value;
      return true;
    });

    expect(await copyText('hello', document)).toBe(true);
    expect(valueDuring).toBe('hello');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('places the textarea in the open modal dialog', async () => {
    setClipboard(undefined);
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    vi.spyOn(document, 'querySelector').mockImplementation(((selector: string) =>
      selector === 'dialog:modal' ? dialog : null) as typeof document.querySelector);
    let parent: Element | null = null;
    document.execCommand = vi.fn(() => {
      parent = dialog.querySelector('textarea')?.parentElement ?? null;
      return true;
    });

    expect(await copyText('x', document)).toBe(true);
    expect(parent).toBe(dialog);
  });

  it('restores focus', async () => {
    setClipboard(undefined);
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    document.execCommand = vi.fn(() => true);

    await copyText('x', document);
    expect(document.activeElement).toBe(input);
  });

  it.each([
    ['returns false', () => false],
    [
      'throws',
      () => {
        throw new Error('boom');
      },
    ],
  ])('reports double failure when execCommand %s', async (_name, impl) => {
    setClipboard(undefined);
    document.execCommand = vi.fn(impl);

    expect(await copyText('x', document)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe('ng-origin: copy failed');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it.each([
    [
      'the temporary text field cannot be added',
      (failure: Error) => vi.spyOn(document.body, 'append').mockImplementation(() => raise(failure)),
    ],
    [
      'the selection cannot be read',
      (failure: Error) => vi.spyOn(window, 'getSelection').mockImplementation(() => raise(failure)),
    ],
  ])('resolves to false instead of throwing when %s', async (_name, arrange) => {
    setClipboard(undefined);
    document.execCommand = vi.fn(() => true);
    const failure = new Error('refused');
    arrange(failure);

    expect(await copyText('x', document)).toBe(false);
    expect(warn).toHaveBeenCalledExactlyOnceWith('ng-origin: copy failed', {
      clipboardError: new Error('Clipboard API unavailable'),
      fallbackError: failure,
    });
    expect(document.execCommand).not.toHaveBeenCalled();
  });

  it('keeps a successful copy when focus cannot be restored', async () => {
    setClipboard(undefined);
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    const failure = new Error('focus refused');
    vi.spyOn(input, 'focus').mockImplementation(() => raise(failure));
    document.execCommand = vi.fn(() => true);

    expect(await copyText('x', document)).toBe(true);
    expect(warn).toHaveBeenCalledExactlyOnceWith('ng-origin: could not restore focus and selection', failure);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('names both errors when execCommand returns false', async () => {
    const denied = new Error('denied');
    setClipboard({ writeText: () => Promise.reject(denied) });
    document.execCommand = vi.fn(() => false);

    expect(await copyText('x', document)).toBe(false);
    expect(warn).toHaveBeenCalledExactlyOnceWith('ng-origin: copy failed', {
      clipboardError: denied,
      fallbackError: new Error("execCommand('copy') returned false"),
    });
  });
});
