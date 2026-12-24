export interface SemanticRule {
  readonly category: string | readonly string[];
  readonly shape: 'string' | 'array' | 'governing-decision';
  readonly allowsPointer?: boolean;
  readonly workflowLocal?: boolean;
}

const sourceModelCategories = [
  'Use case',
  'Concept',
  'Architecture component',
  'Screen',
  'UI component',
  'UI action',
  'Workflow',
  'Workflow operation',
  'Business rule',
  'Service contract',
  'Technical finding',
];
const governingDecision = { category: 'Developer decision', shape: 'governing-decision' } as const;

const namedRules = new Map<string, SemanticRule>([
  ['relatedIntent', { category: 'Intent proposal', shape: 'string' }],
  ['relatedRule', { category: 'Business rule', shape: 'string' }],
  ['relatedContracts', { category: 'Service contract', shape: 'array' }],
]);

const pathRules = new Map<string, SemanticRule>([
  ['featureScope/real', { category: 'Service contract', shape: 'array' }],
  ['useCaseModel/*/trigger', { category: 'UI action', shape: 'array' }],
  ['architectureModel/*/adapter', { category: 'Architecture component', shape: 'string' }],
  ['userInterfaceModel/screens/*/components/*/action', { category: 'UI action', shape: 'string' }],
  [
    'userInterfaceModel/actions/*/triggers/*/component',
    { category: 'UI component', shape: 'string' },
  ],
  ['userInterfaceModel/actions/*/workflow', { category: 'Workflow', shape: 'string' }],
  ['userInterfaceModel/targetLanding/logout', { category: 'UI action', shape: 'string' }],
  ['userInterfaceModel/targetLanding/screen', { category: 'Screen', shape: 'string' }],
  ['behaviourModel/workflows/*/trigger', { category: 'UI action', shape: 'string' }],
  ['behaviourModel/workflows/*/governingDecision', governingDecision],
  ['behaviourModel/workflows/*/businessRuleIds', { category: 'Business rule', shape: 'array' }],
  ['behaviourModel/workflows/*/transitions/*/from', { category: 'Workflow node', shape: 'string', workflowLocal: true }],
  ['behaviourModel/workflows/*/transitions/*/to', { category: 'Workflow node', shape: 'string', workflowLocal: true }],
  ['behaviourModel/fallbacks/*/operation', { category: 'Workflow operation', shape: 'string' }],
  ['developerIntent/proposals/*/exception', { category: 'Intent proposal', shape: 'string' }],
  ['developerIntent/proposals/*/exceptionTo', { category: 'Intent proposal', shape: 'string' }],
  [
    'functionalVerificationModel/scenarios/*/basis',
    { category: ['Workflow', 'Business rule', 'Technical finding'], shape: 'string' },
  ],
  ['functionalVerificationModel/scenarios/*/governingDecision', governingDecision],
  ['businessRules/*/governingDecision', governingDecision],
  ['businessRules/*/sourceModelReferences', { category: sourceModelCategories, shape: 'array' }],
  ['developerIntent/decisions/*/targetRuleIds', { category: 'Business rule', shape: 'array' }],
  [
    'developerIntent/decisions/*/modelLocations',
    {
      category: [
        ...sourceModelCategories,
        'Intent proposal',
        'Developer decision',
        'Verification test',
      ],
      shape: 'array',
      allowsPointer: true,
    },
  ],
  [
    'developerIntent/decisions/*/relatedDecisionIds',
    { category: 'Developer decision', shape: 'array' },
  ],
  [
    'developerIntent/scopeChangeProposals/*/decisionId',
    { category: 'Developer decision', shape: 'string' },
  ],
]);

const evidenceContainers = new Set([
  'evidence',
  'additionalEvidence',
  'componentEvidence',
  'runtimeVisualEvidence',
  'runtimeEvidence',
  'evidenceReferences',
]);

const provenanceContainers = new Set(['traceability', 'provenance', 'previousLineage']);

export type ReferenceKind =
  'semantic' | 'evidence' | 'artifact' | 'lineage' | 'external-resource' | 'unclassified';
type Rule =
  | { readonly kind: 'semantic'; readonly semantic: SemanticRule }
  | { readonly kind: Exclude<ReferenceKind, 'semantic'> };

export function referenceRule(
  property: string,
  path: string,
  segments: readonly (string | number)[],
): Rule | undefined {
  if (path === 'metadata/parentArtifact' || path === 'metadata/previousLineage/artifact')
    return { kind: 'lineage' };
  const inEvidence = segments
    .slice(0, -1)
    .some((segment) => typeof segment === 'string' && evidenceContainers.has(segment));
  if (inEvidence && (property === 'artifact' || property === 'source')) return { kind: 'evidence' };
  if (
    property === 'artifact' ||
    path === 'metadata/baseline/filename' ||
    path === 'userInterfaceModel/localization/availableResourceFiles' ||
    path === 'userInterfaceModel/screens/*/components/*/asset' ||
    path === 'userInterfaceModel/screens/*/background/variants/*/asset'
  )
    return { kind: 'artifact' };
  if (path === 'externalContracts/baseUrl/value') return { kind: 'external-resource' };
  const inProvenance = segments
    .slice(0, -1)
    .some((segment) => typeof segment === 'string' && provenanceContainers.has(segment));
  const semantic =
    inEvidence || inProvenance ? undefined : (pathRules.get(path) ?? namedRules.get(property));
  if (semantic) return { kind: 'semantic', semantic };
  if (
    !inEvidence &&
    (path === 'behaviourModel/workflows/*/onUnhandledException/target' ||
      /^(ref|refs|reference|references|targetId|sourceId)$|(?:Ref|Refs|Reference|References)$/.test(
        property,
      ))
  ) {
    return { kind: 'unclassified' };
  }
  return undefined;
}
