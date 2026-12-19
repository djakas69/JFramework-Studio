import { Routes } from '@angular/router';
import { plannedFeatures } from './core/navigation';
import { feature as dependencies } from './features/dependencies/dependencies.route';
import { feature as modelExplorer } from './features/model-explorer/model-explorer.route';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Home',
    loadComponent: () => import('./features/home/home').then((module) => module.Home),
  },
  {
    path: modelExplorer.path,
    title: modelExplorer.label,
    loadComponent: () =>
      import('./features/model-explorer/model-explorer').then((module) => module.ModelExplorer),
  },
  {
    path: dependencies.path + '/impact',
    title: 'Change Impact Analysis',
    loadComponent: () =>
      import('./features/dependencies/impact/change-impact').then((module) => module.ChangeImpact),
  },
  {
    path: dependencies.path + '/graph',
    title: 'Dependency Graph',
    loadComponent: () =>
      import('./features/dependencies/dependency-graph').then((module) => module.DependencyGraph),
  },
  {
    path: dependencies.path,
    title: 'Reference Explorer',
    loadComponent: () =>
      import('./features/dependencies/reference-explorer').then(
        (module) => module.ReferenceExplorer,
      ),
  },
  ...plannedFeatures.map(({ path, label }) => ({
    path,
    title: label,
    loadComponent: () => import('./shared/planned-feature').then((module) => module.PlannedFeature),
  })),
  { path: '**', redirectTo: '' },
];
