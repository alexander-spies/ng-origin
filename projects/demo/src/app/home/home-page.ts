import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CardShell } from '../shell/card-shell';
import { TemplateHost } from '../shell/template-host';

@Component({
  selector: 'demo-home-page',
  imports: [
    CardShell,
    TemplateHost,
    MatButtonModule,
    MatMenuModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
  ],
  template: `
    <h1 data-testid="title">{{ 'home.title' | translate }}</h1>

    <button data-testid="lang-de" (click)="translate.use('de')">DE</button>
    <button data-testid="lang-en" (click)="translate.use('en')">EN</button>

    <a data-testid="view-all" class="demo-home__view-all" href="/items"
      >{{ 'home.actions.viewAll' | translate }} (57)</a
    >
    <span data-testid="new-items">{{ 'home.newItems' | translate: { count: 57 } }}</span>

    <demo-card-shell>
      <h2 header>Card</h2>
      <a data-testid="projected-link" class="demo-home__link" href="/items/42/details/notes">Open item</a>
    </demo-card-shell>

    <button data-testid="material-button" mat-flat-button>Save</button>

    <button data-testid="menu-trigger" mat-button [matMenuTriggerFor]="menu">Menu</button>
    <mat-menu #menu="matMenu">
      <button data-testid="menu-item-edit" mat-menu-item>Edit</button>
    </mat-menu>

    <mat-form-field>
      <mat-label>Fruit</mat-label>
      <mat-select data-testid="select">
        <mat-option data-testid="option-apple" value="apple">Apple</mat-option>
      </mat-select>
    </mat-form-field>

    <ul class="demo-list">
      @for (item of items; track item) {
        <li class="demo-list__item" data-cypress="list-item">{{ item }}</li>
      }
    </ul>

    <form>
      <input data-testid="email-input" name="email" value="a@b.de" />
      <input data-testid="password-input" type="password" name="password" autocomplete="current-password" />
    </form>

    <a data-testid="plain-link" href="/files/report.pdf">Report</a>

    <button data-testid="counter-button" (click)="count.set(count() + 1)">Count</button>
    <span data-testid="counter-value">{{ count() }}</span>

    <button data-testid="disabled-button" disabled>Disabled</button>

    <a data-testid="ticket-link" title="DEMO-1234" href="/tickets">Ticket</a>

    <p data-testid="paragraph">Some text to select</p>

    <button data-testid="open-dialog" (click)="dialog.showModal()">Open dialog</button>
    <dialog #dialog data-testid="native-dialog">
      <button data-testid="dialog-button" (click)="dialogClicks.set(dialogClicks() + 1)">Confirm</button>
      <span data-testid="dialog-clicks">{{ dialogClicks() }}</span>
      <button data-testid="close-dialog" (click)="dialog.close()">Close</button>
    </dialog>

    <button data-testid="open-popover" popovertarget="demo-popover">Open popover</button>
    <div id="demo-popover" popover data-testid="popover">
      <button data-testid="popover-button">Inside popover</button>
    </div>

    <ng-template #elsewhere>
      <button data-testid="outlet-button">Rendered elsewhere</button>
    </ng-template>
    <demo-template-host [template]="elsewhere" />
  `,
})
export class HomePage {
  protected readonly translate = inject(TranslateService);
  protected readonly items = ['One', 'Two', 'Three'];
  protected readonly count = signal(0);
  protected readonly dialogClicks = signal(0);
}
