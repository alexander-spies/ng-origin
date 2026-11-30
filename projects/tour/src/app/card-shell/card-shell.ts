import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'tour-card-shell',
  template: `
    <div class="card-shell__actions"><ng-content select="button" /></div>
    <ng-content />
  `,
  styleUrl: './card-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card-shell' },
})
export class CardShell {}
