// Angular itself defines globals (`ngDevMode`) when it loads; that is the peer dependency's setup, not ng-origin's.
import '@angular/core';
// Likewise for the ngx-translate peer dependency that the `ng-origin/ngx-translate` entry imports.
import '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';

// This file must not import any ng-origin module statically: a global defined while a module loads would already be
// in the snapshot, and loading the module again only redefines it.
describe('ng-origin entry points', () => {
  it('import has no side effects', async () => {
    vi.resetModules();
    const windowListener = vi.spyOn(window, 'addEventListener');
    const documentListener = vi.spyOn(document, 'addEventListener');
    // Non-enumerable and symbol keys too: `start` defines `window.ngOrigin` as non-enumerable.
    const keys = Reflect.ownKeys(window);
    const html = document.documentElement.outerHTML;

    await import('ng-origin');
    await import('ng-origin/runtime');
    await import('ng-origin/ngx-translate');

    expect(windowListener).not.toHaveBeenCalled();
    expect(documentListener).not.toHaveBeenCalled();
    expect(Reflect.ownKeys(window)).toEqual(keys);
    expect(document.documentElement.outerHTML).toBe(html);
  });
});
