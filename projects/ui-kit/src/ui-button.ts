import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'button[ui-button]',
  template: '<ng-content />',
  styleUrl: './ui-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-button',
    '[class.ui-button--secondary]': "variant() === 'secondary'",
  },
})
export class UiButton {
  readonly variant = input<'primary' | 'secondary'>('primary');
}
