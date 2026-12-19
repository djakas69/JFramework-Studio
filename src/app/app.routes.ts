import { Routes } from '@angular/router';
import { plannedFeatures } from './core/navigation';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Home',
    loadComponent: () => import('./features/home/home').then((module) => module.Home),
  },
  ...plannedFeatures.map(({ path, label }) => ({
    path,
    title: label,
    loadComponent: () => import('./shared/planned-feature').then((module) => module.PlannedFeature),
  })),
  { path: '**', redirectTo: '' },
];
