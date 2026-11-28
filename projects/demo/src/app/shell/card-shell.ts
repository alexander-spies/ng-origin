import { Component } from '@angular/core';

@Component({
  selector: 'demo-card-shell',
  template: `<section class="demo-card"><ng-content select="[header]" /><ng-content /></section>`,
})
export class CardShell {}
