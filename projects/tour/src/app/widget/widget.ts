import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiButton } from 'ui-kit';

import { CardShell } from '../card-shell/card-shell';

@Component({
  selector: 'tour-widget',
  imports: [CardShell, UiButton, CdkMenu, CdkMenuItem, CdkMenuTrigger],
  templateUrl: './widget.html',
  styleUrl: './widget.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'widget' },
})
export class Widget {
  readonly title = input.required<string>();
  readonly value = input.required<string>();
  readonly note = input.required<string>();
}
