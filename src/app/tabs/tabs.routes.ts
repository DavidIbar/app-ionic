import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { authGuard } from '../guards/auth.guard';
import { adminGuard } from '../guards/admin.guard';
import { userGuard } from '../guards/user.guard';

export const routes: Routes = [
  {
    path: '',
    component: TabsPage,
    canActivate: [authGuard],
    children: [
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () => import('../admin/admin.page').then((m) => m.AdminPage),
      },
      {
        path: 'tab1',
        canActivate: [userGuard],
        loadComponent: () => import('../tab1/tab1.page').then((m) => m.Tab1Page),
      },
      {
        path: 'tab2',
        loadComponent: () => import('../tab2/tab2.page').then((m) => m.Tab2Page),
      },
      {
        path: 'tab3',
        loadComponent: () => import('../tab3/tab3.page').then((m) => m.Tab3Page),
      },
      {
        path: 'pausas-activas',
        loadComponent: () => import('../pausas-activas/pausas-activas.page').then((m) => m.PausasActivasPage),
      },
      {
        path: 'graphql',
        loadComponent: () => import('../graphql-paginator/graphql-paginator.page').then((m) => m.GraphqlPaginatorPage),
      },
      {
        path: 'origen-datos',
        loadComponent: () => import('../data-source/data-source.page').then((m) => m.DataSourcePage),
      },
      {
        path: 'sensores',
        loadComponent: () => import('../sensores/sensores.page').then((m) => m.SensoresPage),
      },
      {
        path: 'perfil',
        loadComponent: () => import('../perfil/perfil.page').then((m) => m.PerfilPage),
      },
      {
        path: '',
        redirectTo: '/tabs/tab1',
        pathMatch: 'full',
      },
    ],
  },
];
