import { Component } from '@angular/core';

@Component({
  selector: 'demo-root',
  // The NgModule configuration needs a non-standalone component on purpose.
  // eslint-disable-next-line @angular-eslint/prefer-standalone
  standalone: false,
  template: `<button class="demo-module__button" data-testid="module-button">Module button</button>`,
})
export class ModuleRoot {}
