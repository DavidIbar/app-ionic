import { Routes } from '@angular/router';
import { entryGuard } from './guards/entry.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canMatch: [entryGuard],
    loadComponent: () =>
      import('./login/login.page').then(m => m.LoginPage),
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./login/login.page').then(m => m.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./register/register.page').then(m => m.RegisterPage),
  },
  {
    path: 'origen-datos',
    loadComponent: () =>
      import('./data-source/data-source.page')
        .then(m => m.DataSourcePage),
  },
  {
    path: 'tabs',
    loadChildren: () =>
      import('./tabs/tabs.routes').then(m => m.routes),
  },
  {
    path: '**',
    redirectTo: '',
  },
];