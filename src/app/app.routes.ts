import { Routes } from '@angular/router';
import { plannedFeatures } from './core/navigation';
import { feature as dependencies } from './features/dependencies/dependencies.route';
import { feature as modelExplorer } from './features/model-explorer/model-explorer.route';
import { feature as history } from './features/history/history.route';
import { feature as analysis } from './features/analysis/analysis.route';
import { feature as aiWorkspace } from './features/ai-workspace/ai-workspace.route';
import { feature as developerIntent } from './features/developer-intent/developer-intent.route';
import { feature as projects } from './features/projects/projects.route';
import { feature as featureDesigner } from './features/feature-designer/feature-designer.route';
import { feature as workflowDesigner } from './features/workflow-designer/workflow-designer.route';

import { feature as businessRequests } from './features/business-requests/business-requests.route';

export const routes: Routes = [
  {
    path: 'implementation-feedback',
    title: 'Implementation Feedback',
    loadComponent: () =>
      import('./features/visual-system/feedback').then((m) => m.ImplementationFeedback),
  },
  {
    path: 'implementation-review',
    title: 'Implementation Review',
    loadComponent: () =>
      import('./features/visual-system/implementation-review').then((m) => m.ImplementationReview),
  },
  {
    path: 'design-handoff',
    title: 'Design Handoff',
    loadComponent: () => import('./features/visual-system/handoff').then((m) => m.DesignHandoff),
  },
  {
    path: 'visual-system-explorer',
    title: 'Visual System Explorer',
    loadComponent: () =>
      import('./features/visual-system/explorer').then((m) => m.VisualSystemExplorer),
  },
  {
    path: 'implementation-specification',
    title: 'Implementation Specification',
    loadComponent: () =>
      import('./features/specification/specification').then((m) => m.SpecificationDesigner),
  },
  {
    path: 'solution-designer',
    title: 'Solution Designer',
    loadComponent: () =>
      import('./features/solution-designer/solution-designer').then((m) => m.SolutionDesigner),
  },
  {
    path: businessRequests.path,
    title: businessRequests.label,
    loadComponent: () =>
      import('./features/business-requests/business-requests').then(
        (module) => module.BusinessRequests,
      ),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Home',
    loadComponent: () => import('./features/home/home').then((module) => module.Home),
  },
  {
    path: projects.path,
    title: projects.label,
    loadComponent: () =>
      import('./features/projects/project-workspace').then((module) => module.ProjectWorkspace),
  },
  {
    path: featureDesigner.path,
    title: featureDesigner.label,
    loadComponent: () =>
      import('./features/feature-designer/feature-designer').then(
        (module) => module.FeatureDesigner,
      ),
  },
  {
    path: workflowDesigner.path,
    title: workflowDesigner.label,
    loadComponent: () =>
      import('./features/workflow-designer/workflow-designer').then(
        (module) => module.WorkflowDesigner,
      ),
  },
  {
    path: modelExplorer.path + '/edit',
    title: 'Controlled Model Editing',
    loadComponent: () =>
      import('./features/model-explorer/editing/controlled-editor').then(
        (module) => module.ControlledEditor,
      ),
  },
  {
    path: history.path,
    title: history.label,
    loadComponent: () =>
      import('./features/history/revision-history').then((module) => module.RevisionHistory),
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
  {
    path: analysis.path + '/evidence-package',
    title: 'Feature Evidence Package',
    loadComponent: () =>
      import('./features/analysis/evidence-package/feature-evidence-package').then(
        (module) => module.FeatureEvidencePackage,
      ),
  },
  {
    path: analysis.path,
    title: 'Analysis Explorer',
    loadComponent: () =>
      import('./features/analysis/analysis-explorer').then((module) => module.AnalysisExplorer),
  },
  {
    path: aiWorkspace.path + '/adoption',
    title: 'Model Adoption Workspace',
    loadComponent: () =>
      import('./features/ai-workspace/adoption/adoption-workspace').then(
        (module) => module.AdoptionWorkspace,
      ),
  },
  {
    path: aiWorkspace.path + '/reconciliation-review',
    title: 'Model Reconciliation Review',
    loadComponent: () =>
      import('./features/ai-workspace/reconciliation-review/reconciliation-review').then(
        (module) => module.ReconciliationReview,
      ),
  },
  {
    path: aiWorkspace.path + '/reconciliation',
    title: 'Model Reconciliation Workspace',
    loadComponent: () =>
      import('./features/ai-workspace/reconciliation/reconciliation-workspace').then(
        (module) => module.ReconciliationWorkspace,
      ),
  },
  {
    path: aiWorkspace.path + '/candidate-review',
    title: 'Model Candidate Review',
    loadComponent: () =>
      import('./features/ai-workspace/candidate-review/candidate-review').then(
        (module) => module.CandidateReview,
      ),
  },
  {
    path: aiWorkspace.path,
    title: aiWorkspace.label,
    loadComponent: () =>
      import('./features/ai-workspace/ai-workspace').then((module) => module.AiWorkspace),
  },
  {
    path: developerIntent.path,
    title: 'Developer Intent Workspace',
    loadComponent: () =>
      import('./features/developer-intent/developer-intent').then(
        (module) => module.DeveloperIntent,
      ),
  },
  ...plannedFeatures.map(({ path, label }) => ({
    path,
    title: label,
    loadComponent: () => import('./shared/planned-feature').then((module) => module.PlannedFeature),
  })),
  { path: '**', redirectTo: '' },
];
