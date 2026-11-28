import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { ModuleRoot } from './module-root';

@NgModule({
  imports: [BrowserModule],
  declarations: [ModuleRoot],
  bootstrap: [ModuleRoot],
})
export class AppModule {}
