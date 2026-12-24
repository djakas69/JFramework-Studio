import { isObject } from '../ai-workspace/artifact-json';
import { catalog, linkKey, type BusinessRequest, type PlanItem } from '../planning/change-plan';
import type { SemanticIndex } from '../model/semantic-index';
import { rawValue, type LoadedModel } from '../model/json-model';
import { planningContext } from '../../features/business-requests/planning-context';
import { sha256 } from '../sha256';

export const digest = (text: string) => sha256(new TextEncoder().encode(text));
export function planningScope(request: BusinessRequest, item: PlanItem) {
  const { plan, modified, ...businessRequest } = request;
  if (!plan) throw Error('Missing plan.');
  const { items, requiresReview, ...changePlan } = plan;
  const dependencies: PlanItem[] = [];
  const seen = new Set([item.id]);
  function visit(parent: PlanItem) {
    for (const id of parent.dependencies) {
      if (seen.has(id)) continue;
      seen.add(id);
      const child = items.find((i) => i.id === id);
      if (!child) throw Error('Missing dependency.');
      dependencies.push(child);
      visit(child);
    }
  }
  visit(item);
  return { businessRequest, changePlan, item, dependencies };
}

// Keep scope statements about sensitive fields, omit runtime values and opaque payloads.
export function safe(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(safe);
  if (isObject(value))
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) =>
            !/queryparameters|baseurlexpression|requestbody|responsebody|rawresponse|binary|connectionuri|environmentvariables|runtimevalues|password|secret|token|credential|connectionstring|authorization|apikey|privatekey|headers|payload|rawdata|runtimeEvidence|base64|sourceCode|cookie|encryptedvalue|environmentvalue|sessionid|authorizationcode|sensitivevalue/i.test(
              key.replace(/[^a-z]/gi, ''),
            ),
        )
        .map(([k, v]) => [k, safe(v)]),
    );
  if (typeof value === 'string' && /-----BEGIN|-----END/.test(value)) return '[redacted]';
  if (typeof value === 'string')
    return value
      .split(/\r?\n/)
      .map((line) =>
        /(?:password|pwd|secret|token|access[-_ ]?key|api[-_ ]?key|credential|connection[-_ ]?string|authorization|cookie|private[-_ ]?key)["']?\s*(?:[:=]|is\s+)|(?:bearer|basic)\s+\S+|(?:https?|jdbc|postgres|mysql|mongodb):\/\/\S+|(?:password|token|secret)\s+["'][^"']+["']|:\/\/[^/\s]+@|-----BEGIN|eyJ[\w-]+\.[\w-]+\.|\b(?:sk-|ghp_|AKIA)[\w-]{12,}/i.test(
          line,
        )
          ? '[redacted]'
          : line,
      )
      .join('\n');
  return value;
}

export function semanticContext(
  model: LoadedModel,
  index: SemanticIndex,
  scope: ReturnType<typeof planningScope>,
) {
  const map = catalog(index);
  const links = [
    ...scope.changePlan.selected,
    ...[scope.item, ...scope.dependencies].flatMap((i) => (i.target ? [i.target] : [])),
  ];
  const seeds = links.flatMap((link) => map.get(linkKey(link)) ?? []);
  const graph = planningContext(index, model, seeds);
  const root = JSON.parse(rawValue(model, model.root));
  const {
    identifier,
    name,
    objective,
    description,
    included,
    excluded,
    limitations,
    sourceTechnology,
    targetTechnology,
    openQuestions,
  } = root.featureScope ?? {};
  const related = new Set([
    ...seeds,
    ...graph.structural.map((r) => r.element),
    ...graph.declared.flatMap((r) => (r.target ? [r.target, ...r.sources] : r.sources)),
  ]);
  const declarations = index.elements
    .filter(
      (e) =>
        e.context === 'current' &&
        e.identityProperty === 'id' &&
        (related.has(e) ||
          [
            'businessRules',
            'behaviourModel',
            'conceptualModel',
            'externalContracts',
            'developerIntent',
            'functionalVerificationModel',
            'technicalFindings',
            'useCaseModel',
            'architectureModel',
          ].includes(e.section)),
    )
    .map((e) => ({
      id: e.identifier,
      category: e.category,
      path: e.path,
      declaration: JSON.parse(rawValue(model, e.node)),
    }));
  const contexts = new Set(declarations.map((entry) => entry.path));
  const observedSourceFacts = declarations.filter(
    (e) => e.declaration.classification === 'observedSourceFact',
  );
  const approvedDeveloperIntent = declarations.filter(
    (e) => e.category === 'Developer decision' && e.declaration.status === 'Approved',
  );
  return safe({
    featureScope: {
      identifier,
      name,
      objective,
      description,
      included,
      excluded,
      limitations,
      sourceTechnology: sourceTechnology ?? root.metadata?.sourceTechnology ?? null,
      targetTechnology: targetTechnology ?? root.metadata?.targetTechnology ?? null,
    },
    observedSourceFacts,
    approvedDeveloperIntent,
    otherDeclarations: declarations.filter(
      (e) => !observedSourceFacts.includes(e) && !approvedDeveloperIntent.includes(e),
    ),
    declaredRelationships: index.references
      .filter((ref) => ref.kind === 'semantic' && ref.sources.some((src) => contexts.has(src.path)))
      .map((r) => ({
        from: r.sources.map((s) => s.identifier),
        property: r.property,
        to: r.identifier,
        resolution: r.resolution,
      })),
    computedRelationships: graph.structural.map((r) => ({
      id: r.element.identifier,
      distance: r.distance,
    })),
    unconfirmedFunctionalConsequences: graph.scenarios.map((e) => e.identifier),
    availableEvidence: declarations
      .filter((e) => e.declaration.evidence || e.declaration.evidenceReferences)
      .map((e) => ({ id: e.id, path: e.path })),
    missingInformation: {
      openQuestions,
      unresolved: links.filter((l) => !map.get(linkKey(l))),
      limitations: graph.limitations,
      unknownTechnology:
        (!sourceTechnology && !root.metadata?.sourceTechnology) ||
        (!targetTechnology && !root.metadata?.targetTechnology),
    },
  });
}
