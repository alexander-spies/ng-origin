import { Component } from '@angular/core';

import { NoteCard } from './note-card';

@Component({
  selector: 'demo-item-notes',
  imports: [NoteCard],
  template: `<demo-note-card />`,
})
export class ItemNotes {}
