import { feature as projects } from '../features/projects/projects.route';
import { feature as featureDesigner } from '../features/feature-designer/feature-designer.route';
import { feature as workflowDesigner } from '../features/workflow-designer/workflow-designer.route';
import { feature as analysis } from '../features/analysis/analysis.route';
import { feature as modelExplorer } from '../features/model-explorer/model-explorer.route';
import { feature as dependencies } from '../features/dependencies/dependencies.route';
import { feature as developerIntent } from '../features/developer-intent/developer-intent.route';
import { feature as validation } from '../features/validation/validation.route';
import { feature as aiWorkspace } from '../features/ai-workspace/ai-workspace.route';
import { feature as verification } from '../features/verification/verification.route';
import { feature as history } from '../features/history/history.route';

import { feature as businessRequests } from '../features/business-requests/business-requests.route';

const visualSystem = {
  path: 'visual-system-explorer',
  label: 'Visual System Explorer',
  icon: '◫',
} as const;
const features = [
  projects,
  visualSystem,
  businessRequests,
  featureDesigner,
  workflowDesigner,
  analysis,
  modelExplorer,
  dependencies,
  developerIntent,
  validation,
  aiWorkspace,
  verification,
  history,
] as const;

export const plannedFeatures = features.filter(
  (feature) =>
    feature !== projects &&
    feature !== visualSystem &&
    feature !== businessRequests &&
    feature !== featureDesigner &&
    feature !== workflowDesigner &&
    feature !== modelExplorer &&
    feature !== dependencies &&
    feature !== history &&
    feature !== analysis &&
    feature !== aiWorkspace &&
    feature !== developerIntent,
);
export const navigation = [{ path: '', label: 'Home', icon: '⌂' }, ...features] as const;
