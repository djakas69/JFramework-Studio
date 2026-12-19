export interface SemanticRule {
  readonly category: string;
  readonly shape: 'string' | 'array';
}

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
  ['behaviourModel/fallbacks/*/operation', { category: 'Workflow operation', shape: 'string' }],
  ['developerIntent/proposals/*/exception', { category: 'Intent proposal', shape: 'string' }],
  ['developerIntent/proposals/*/exceptionTo', { category: 'Intent proposal', shape: 'string' }],
]);

const evidenceContainers = new Set([
  'evidence',
  'additionalEvidence',
  'componentEvidence',
  'runtimeVisualEvidence',
  'runtimeEvidence',
]);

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
  const semantic = inEvidence ? undefined : (pathRules.get(path) ?? namedRules.get(property));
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
