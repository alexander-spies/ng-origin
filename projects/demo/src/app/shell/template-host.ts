import { NgTemplateOutlet } from '@angular/common';
import { Component, input, type TemplateRef } from '@angular/core';

/** Renders a template that another component declares. */
@Component({
  selector: 'demo-template-host',
  imports: [NgTemplateOutlet],
  template: `<ng-container [ngTemplateOutlet]="template()" />`,
})
export class TemplateHost {
  readonly template = input.required<TemplateRef<unknown>>();
}
