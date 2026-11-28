import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

import { ItemNotes } from './item-notes';

@Component({
  selector: 'demo-item-details-page',
  imports: [ItemNotes],
  template: `
    <section data-testid="item-details">
      <h1>Item {{ itemId() }}</h1>
      <demo-item-notes />
    </section>
  `,
})
export class ItemDetailsPage {
  protected readonly itemId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('itemId'))));
}
