// Vitest setup: loads the JIT compiler so that partially compiled packages (`@angular/router`, `@ngx-translate/core`)
// can be imported in unit tests. The library itself stays AOT-only and the tests use no TestBed.
//
// Side effect for specs: the compiler publishes `window.ng = { ɵcompilerFacade }`. Specs that set `window.ng` save
// and restore it instead of deleting it.
import '@angular/compiler';
