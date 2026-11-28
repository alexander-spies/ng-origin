import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './module-app/app.module';

platformBrowser()
  .bootstrapModule(AppModule)
  .catch((err) => console.error(err));
