import type { LoadedModel } from '../../core/model/json-model';
import type { SemanticIndex } from '../../core/model/semantic-index';
import { workflowBusinessRules } from '../../core/model/workflow-model';
import { projectDependencies } from '../dependencies/dependency-graph-data';
import { analyzeChange, type RelatedCandidate } from '../dependencies/impact/change-impact-engine';
import { createProposal, initialDraft } from '../dependencies/impact/change-proposal';

/** Evaluate declared anchors with the same bounded traversal as Change Impact Analysis. */
export function workflowImpact(index: SemanticIndex, model: LoadedModel, ids: readonly string[]) {
  const projection = projectDependencies(index);
  const related = new Map<number, RelatedCandidate>();
  const analyses = workflowBusinessRules(index)
    .filter(({ identifier }) => ids.includes(identifier))
    .flatMap((rule) => {
      const proposal = createProposal(model, rule, { ...initialDraft, type: 'modify-behavior' });
      if ('error' in proposal) return [];
      const result = analyzeChange(index, projection, proposal.proposal);
      for (const candidate of result.related) {
        const current = related.get(candidate.element.identityOffset);
        if (!current || candidate.distance < current.distance)
          related.set(candidate.element.identityOffset, candidate);
      }
      return [result];
    });
  const candidates = [...related.values()];
  return {
    decisions: candidates.filter(({ element }) => element.category === 'Developer decision'),
    verification: candidates.filter(({ element }) => element.category === 'Verification test'),
    limitations: [
      ...new Set(analyses.flatMap(({ review }) => review.map(({ explanation }) => explanation))),
    ],
  };
}
