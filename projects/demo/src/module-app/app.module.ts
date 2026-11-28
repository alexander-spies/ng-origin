import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { provideNgOrigin } from 'ng-origin';

import { ModuleRoot } from './module-root';

@NgModule({
  imports: [BrowserModule],
  declarations: [ModuleRoot],
  providers: [provideNgOrigin()],
  bootstrap: [ModuleRoot],
})
export class AppModule {}
