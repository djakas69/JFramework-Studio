import type { ModelElement } from '../../../core/model/element-index';
import { entries } from '../../../core/model/json-model';
import type { ModelReference, SemanticIndex } from '../../../core/model/semantic-index';
import {
  defaultGraphOptions,
  dependencyPath,
  focusDependencies,
  type DependencyStep,
  type projectDependencies,
} from '../dependency-graph-data';
import type { ChangeProposal } from './change-proposal';
import { analyzeIntegrity } from './reference-impact';

export interface RelatedCandidate {
  readonly element: ModelElement;
  readonly distance: number;
  readonly classification: 'direct' | 'indirect';
  readonly path: readonly DependencyStep[];
  readonly directReferences: readonly DependencyStep[];
  readonly directions: string;
  readonly rule: string;
  readonly explanation: string;
}

interface ReviewFinding {
  readonly rule: string;
  readonly explanation: string;
  readonly element?: ModelElement;
  readonly reference?: ModelReference;
}

function declaredVerification(element: ModelElement) {
  const values = Array.from(entries(element.node)).flatMap(({ key, node }) =>
    typeof key === 'string' &&
    ['status', 'targetStatus', 'originalEvidenceStatus'].includes(key) &&
    typeof node.value === 'string' &&
    node.value.trim()
      ? [{ property: key, value: node.value }]
      : [],
  );
  return values.map((value) => ({
    ...value,
    verified: ['verified', 'passed', 'user verified original'].includes(
      value.value.trim().toLowerCase(),
    ),
  }));
}

export function analyzeChange(
  index: SemanticIndex,
  projection: ReturnType<typeof projectDependencies>,
  proposal: ChangeProposal,
) {
  const focus = proposal.element;
  const base = focusDependencies(projection, focus.identityOffset, [], {
    ...defaultGraphOptions,
    depth: proposal.depth,
    maxNodes: proposal.maxNodes,
    maxEdges: proposal.maxEdges,
    context: focus.context,
  });
  const direct = new Map<number, DependencyStep[]>();
  for (const edge of base.edges) {
    if (
      !edge.target ||
      edge.source === edge.target ||
      (edge.source !== focus && edge.target !== focus)
    )
      continue;
    const outgoing = edge.source === focus;
    const to = outgoing ? edge.target : edge.source;
    const step: DependencyStep = {
      edge,
      from: focus,
      to,
      direction: outgoing ? 'outgoing' : 'incoming',
    };
    const previous = direct.get(to.identityOffset);
    if (previous) previous.push(step);
    else direct.set(to.identityOffset, [step]);
  }

  const related: RelatedCandidate[] = base.nodes
    .filter((element) => element !== focus)
    .map((element) => {
      const path = dependencyPath(base.predecessors, element);
      const directReferences = direct.get(element.identityOffset) ?? [];
      const direction = [
        ...new Set(
          (directReferences.length ? directReferences : path).map((step) => step.direction),
        ),
      ].join(' + ');
      return {
        element,
        path,
        directReferences,
        directions: direction,
        distance: path.length,
        classification: path.length === 1 ? 'direct' : 'indirect',
        rule: path.length === 1 ? 'Direct resolved reference' : 'Shortest discovered resolved path',
        explanation:
          path.length === 1
            ? `${directReferences.length} explicit resolved reference occurrence(s) connect this element to the proposal target.`
            : `Reached in ${path.length} reference hops within the selected depth and limits.`,
      };
    });

  const verification = related
    .filter((candidate) => candidate.element.category === 'Verification test')
    .map((candidate) => ({
      candidate,
      verifiedOutcomes: declaredVerification(candidate.element).filter(
        (outcome) => outcome.verified,
      ),
    }));
  const review: ReviewFinding[] = [];
  if (proposal.type !== 'rename' && proposal.type !== 'remove') {
    review.push({
      rule: 'Developer intent review',
      explanation:
        'A proposed value or description does not establish a deterministic functional consequence.',
      element: focus,
    });
  }
  if (
    proposal.type === 'remove' &&
    index.references.some(
      (reference) => reference.locator === 'pointer' && reference.scope?.context === focus.context,
    )
  ) {
    review.push({
      rule: 'Positional model locations',
      explanation:
        'Removing an element can shift JSON Pointer targets. Review affected model locations before approving an edit.',
      element: focus,
    });
  }
  if (!verification.length) {
    review.push({
      rule: 'Verification coverage unknown',
      explanation:
        'No verification test is reachable through recognized resolved references within this analysis.',
      element: focus,
    });
  }
  if (base.omitted.depth || base.omitted.limit) {
    review.push({
      rule: 'Traversal boundary',
      explanation: `${base.omitted.depth} encountered bindings extend past the chosen depth and ${base.omitted.limit} were omitted by the size limits.`,
      element: focus,
    });
  }
  const seen = new Set<number>();
  for (const element of base.nodes) {
    for (const reference of index.outgoing(element)) {
      if (
        seen.has(reference.offset) ||
        (reference.kind !== 'semantic' && reference.kind !== 'unclassified') ||
        reference.resolution === 'resolved' ||
        (reference.scope && reference.scope.context !== focus.context)
      )
        continue;
      seen.add(reference.offset);
      review.push({
        rule: 'Reference resolution limitation',
        reference,
        element,
        explanation: `The ${reference.property} declaration is ${reference.resolution}; review its target and declared convention.`,
      });
    }
  }

  const unbound = index.references.filter(
    (ref) => ref.scope?.context === focus.context && !ref.sources.length,
  );
  for (const reference of unbound) {
    review.push({
      rule: 'Structural reference location',
      reference,
      explanation:
        'The declaration has a structural location but no indexed source element for traversal.',
    });
  }
  if (projection.incompatibleSources) {
    review.push({
      rule: 'Context boundary',
      element: focus,
      explanation: `${projection.incompatibleSources} cross-context source binding(s) are excluded from the model graph.`,
    });
  }

  const integrity = analyzeIntegrity(index, proposal);
  const resolutionGaps = review.filter((finding) => finding.reference !== undefined).length;
  const graphNodes = new Map(base.nodes.map((node) => [node.identityOffset, node]));
  const graphEdges = new Map(base.edges.map((edge) => [edge.id, edge]));
  const integrityNodes = new Set<number>();
  const integrityEdges = new Set<string>();
  let diagnostics = base.diagnosticCount;
  let unplotted = 0;
  for (const finding of integrity.findings) {
    if (finding.kind === 'conflict') {
      integrityNodes.add(focus.identityOffset);
      let missing = false;
      for (const element of finding.conflicts) {
        if (
          !graphNodes.has(element.identityOffset) &&
          graphNodes.size + diagnostics >= proposal.maxNodes
        ) {
          missing = true;
          continue;
        }
        graphNodes.set(element.identityOffset, element);
        integrityNodes.add(element.identityOffset);
      }
      if (missing) unplotted++;
      continue;
    }
    const bindings = projection.byReference.get(finding.reference.offset) ?? [];
    let missing = !bindings.length;
    for (const edge of bindings) {
      if (!graphEdges.has(edge.id)) {
        const endpoints = new Map(
          [edge.source, ...(edge.target ? [edge.target] : [])].map((element) => [
            element.identityOffset,
            element,
          ]),
        );
        const additional =
          [...endpoints.keys()].filter((offset) => !graphNodes.has(offset)).length +
          (edge.target ? 0 : 1);
        if (
          graphEdges.size >= proposal.maxEdges ||
          graphNodes.size + diagnostics + additional > proposal.maxNodes
        ) {
          missing = true;
          continue;
        }
        for (const [offset, element] of endpoints) graphNodes.set(offset, element);
        graphEdges.set(edge.id, edge);
        if (!edge.target) diagnostics++;
      }
      integrityEdges.add(edge.id);
      integrityNodes.add(edge.source.identityOffset);
      if (edge.target) integrityNodes.add(edge.target.identityOffset);
    }
    if (missing) unplotted++;
  }

  return {
    proposal,
    integrity,
    related,
    verification,
    review,
    directCount: direct.size,
    graph: {
      ...base,
      nodes: [...graphNodes.values()],
      edges: [...graphEdges.values()],
      diagnosticCount: diagnostics,
    },
    integrityNodes,
    integrityEdges,
    unplotted,
    resolutionGaps,
  };
}
