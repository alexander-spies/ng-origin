import { Component } from '@angular/core';

@Component({
  selector: 'demo-note-card',
  template: `<button class="demo-note__action" data-testid="note-action">Mark done</button>`,
})
export class NoteCard {}
