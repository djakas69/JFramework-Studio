import type { ModelElement } from '../../core/model/element-index';
import type { LoadedModel } from '../../core/model/json-model';
import type { SemanticIndex } from '../../core/model/semantic-index';
import { workflowText } from '../../core/model/workflow-model';
import { projectDependencies } from '../dependencies/dependency-graph-data';
import { analyzeChange, type RelatedCandidate } from '../dependencies/impact/change-impact-engine';
import { createProposal, initialDraft } from '../dependencies/impact/change-proposal';
import { linkKey, type ChangePlan } from '../../core/planning/change-plan';
import { declaredEvidence } from '../../core/analysis/baseline-evidence';

export function labelFor(element: ModelElement) {
  if (element.category === 'Other element' && element.section === 'behaviourModel')
    return element.path.includes('["steps"]') ? 'Workflow activity' : 'Behaviour element';
  return element.category;
}

export function declaredText(element: ModelElement) {
  return (
    workflowText(element.node, 'statement') ||
    workflowText(element.node, 'scenario') ||
    workflowText(element.node, 'description') ||
    element.description ||
    ''
  );
}

export function planningContext(
  index: SemanticIndex,
  model: LoadedModel,
  seeds: readonly ModelElement[],
) {
  const projection = projectDependencies(index);
  const expanded = new Map<number, RelatedCandidate>();
  const declared = new Map<number, ReturnType<SemanticIndex['outgoing']>[number]>();
  const limitations = new Set<string>();
  const candidates = new Map<number, ModelElement>();
  for (const element of seeds) {
    candidates.set(element.identityOffset, element);
    for (const ref of [...index.outgoing(element), ...index.incoming(element)]) {
      if (ref.kind === 'semantic') declared.set(ref.offset, ref);
    }
    const proposal = createProposal(model, element, { ...initialDraft, type: 'modify-behavior' });
    if ('error' in proposal) {
      limitations.add(proposal.error);
      continue;
    }
    const analysis = analyzeChange(index, projection, proposal.proposal);
    for (const related of analysis.related) {
      const current = expanded.get(related.element.identityOffset);
      if (!current || current.distance > related.distance)
        expanded.set(related.element.identityOffset, related);
    }
    for (const finding of analysis.review)
      if (finding.rule !== 'Developer intent review') limitations.add(finding.explanation);
  }
  for (const candidate of expanded.values())
    candidates.set(candidate.element.identityOffset, candidate.element);
  const ordered = [...candidates.values()];
  return {
    seedIds: new Set(seeds.map((element) => element.identityOffset)),
    directIds: new Set(
      [...expanded.values()]
        .filter((item) => item.distance === 1)
        .map((item) => item.element.identityOffset),
    ),
    declared: [...declared.values()],
    structural: [...expanded.values()].filter(
      (item) => item.distance > 1 && !seeds.includes(item.element),
    ),
    evidence: ordered.filter((element) => declaredEvidence(element.node, element.path).length),
    scenarios: ordered.filter((element) => element.category === 'Verification test'),
    decisions: ordered.filter((element) => element.category === 'Developer decision'),
    rules: ordered.filter((element) => element.category === 'Business rule'),
    limitations: [...limitations],
  };
}

export function anchors(plan: ChangePlan) {
  return [
    ...new Map(
      [...plan.selected, ...plan.items.flatMap((item) => (item.target ? [item.target] : []))].map(
        (ref) => [linkKey(ref), ref],
      ),
    ).values(),
  ];
}
