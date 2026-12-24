import {
  candidatePointer,
  resolveCandidateLocation,
  type CandidateInspection,
  type CandidateTarget,
} from '../candidate-review/candidate-inspection';
import type { ReviewFinding } from '../candidate-review/review-response';
import { questionUnresolved } from '../reconciliation/reconciliation-input';
import { sameJson } from '../reconciliation/intent-decision-history';
import type { IntentDecision } from '../../developer-intent/intent-decisions';
import { isObject, nonblank } from '../artifact-json';
import { entries, rawValue } from '../../model/json-model';
import { compareModelStructure, pointerContains, type Difference } from './model-comparison';
import { validateProtectedContext } from './protected-context';
import type { ReviewReconciliationRequest } from './review-request';
import {
  decisionReference,
  type DecisionResult,
  type ReviewReconciliationResponse,
} from './review-response';

export interface ReviewedDecision {
  readonly decision: IntentDecision;
  readonly result?: DecisionResult;
  readonly changes: readonly number[];
}

function pointers(
  candidate: CandidateInspection,
  locations: readonly string[],
  label: string,
  findings: ReviewFinding[],
): string[] {
  const resolved: string[] = [];
  if (new Set(locations).size !== locations.length)
    findings.push({ severity: 'error', message: `${label} repeats a model location.` });
  for (const location of locations) {
    const target =
      location === '' || location.startsWith('/')
        ? resolveCandidateLocation(candidate, location)
        : null;
    if (!target || 'error' in target)
      findings.push({
        severity: 'error',
        message: `${label} has an unresolved JSON Pointer ${location || '(root)'}.`,
      });
    else resolved.push(target.target.pointer);
  }
  return resolved;
}

function covers(paths: readonly string[], location: string | null): boolean {
  return location !== null && paths.some((path) => pointerContains(path, location));
}

function matchingTraces(
  change: Difference,
  original: readonly string[],
  affected: readonly string[],
): boolean {
  return change.kind === 'Removed'
    ? covers(original, change.before)
    : covers(affected, change.after);
}

function signature(candidate: CandidateInspection, target: CandidateTarget) {
  return [...entries(target.row.node)]
    .filter(({ key }) => key !== 'id' && key !== 'originalId')
    .map(({ key, node }) => [key, JSON.parse(rawValue(candidate.model, node)) as unknown] as const)
    .sort(([a], [b]) => String(a).localeCompare(String(b)));
}

export function analyzeReconciliation(
  request: ReviewReconciliationRequest,
  response: ReviewReconciliationResponse,
) {
  const original = request.intent.context.candidate;
  const reconciled = response.candidate;
  const comparison = compareModelStructure(original.model, reconciled.model);
  const findings = validateProtectedContext(request, response, comparison);
  const block = (message: string) => findings.push({ severity: 'error', message });
  const manual = (message: string) => findings.push({ severity: 'manual', message });
  const operative = request.intent.decisions.filter((item) => item.status === 'Approved');
  const historicalAndCurrent = new Map(operative.map((item) => [item.id, item]));
  const cycle = request.evolution ? [request.evolution.decision] : operative;
  const decisions = new Map(cycle.map((item) => [item.id, item]));
  const originalQuestions = new Map(request.intent.questions.map((item) => [item.id, item]));
  if (request.requestId !== response.requestId)
    block('The response requestId does not match the imported request.');
  for (const id of new Set(comparison.duplicateIds))
    block(`Ambiguous or duplicate model ID in a sibling array · ${id}.`);
  for (const model of [original, reconciled]) {
    for (const finding of model.semantic.diagnostics) {
      if (finding.kind === 'repeated-current' || finding.kind === 'repeated-historical')
        block(`Duplicate model ID in one semantic scope · ${finding.elements[0]?.identifier}.`);
    }
  }
  for (const location of comparison.reorderedArrays)
    manual(
      `Stable elements changed order at ${location || '(root)'}. Review any order-dependent behavior.`,
    );

  const results = new Map<string, DecisionResult>();
  const resultLocations = new Map<string, string[]>();
  for (const result of response.results) {
    const decision = decisions.get(result.decisionId);
    if (!decision || decision.revision !== result.revision || results.has(result.decisionId)) {
      block(
        `Invalid, non-operative, duplicate or wrong-revision decision result · ${result.decisionId} revision ${result.revision}.`,
      );
      continue;
    }
    results.set(result.decisionId, result);
    resultLocations.set(
      result.decisionId,
      pointers(
        reconciled,
        result.affectedModelLocations,
        `Decision ${result.decisionId}`,
        findings,
      ),
    );
  }
  for (const item of cycle)
    if (!results.has(item.id))
      block(`Missing decision reconciliation result for ${item.id} revision ${item.revision}.`);

  const declaredRenames = new Set<string>();
  const traceChanges: (readonly number[])[] = [];
  const traceByChange = new Map<number, number[]>();
  const changesByDecision = new Map<string, Set<number>>();
  for (const [index, trace] of response.traces.entries()) {
    const label = `Trace ${index + 1}`;
    const before = pointers(
      original,
      trace.originalModelLocations,
      label + ' original model',
      findings,
    );
    const after = pointers(
      reconciled,
      trace.affectedModelLocations,
      label + ' reconciled model',
      findings,
    );
    if (before.includes('') || after.includes(''))
      manual(`${label} declares a model-wide location. Review whether its scope is justified.`);
    const governors = new Set<string>();
    for (const item of trace.governingDecisions) {
      const decision = decisions.get(item.decisionId);
      if (!decision || decision.revision !== item.revision || governors.has(item.decisionId))
        block(
          `${label} uses an invalid, duplicate, non-operative or wrong-revision governing decision ${item.decisionId}.`,
        );
      else governors.add(item.decisionId);
    }
    for (const reference of trace.evidenceReferences) {
      for (const issue of request.intent.context.resolveEvidence(reference).errors)
        block(`${label} evidence ${reference.evidenceId} · ${issue}`);
    }

    const indexes: number[] = [];
    for (const [changeIndex, change] of comparison.changes.entries()) {
      if (!matchingTraces(change, before, after)) continue;
      indexes.push(changeIndex);
      const existing = traceByChange.get(changeIndex) ?? [];
      existing.push(index);
      traceByChange.set(changeIndex, existing);
      for (const decisionId of governors) {
        const previous = changesByDecision.get(decisionId) ?? new Set<number>();
        previous.add(changeIndex);
        changesByDecision.set(decisionId, previous);
        if (
          change.after !== null &&
          results.has(decisionId) &&
          !covers(resultLocations.get(decisionId) ?? [], change.after)
        ) {
          // A trace can cover multiple decisions. Another valid record may
          // govern the same change for a different decision.
          const hasResultLocation = [...governors].some((id) =>
            covers(resultLocations.get(id) ?? [], change.after),
          );
          if (!hasResultLocation && decisionId === governors.values().next().value)
            manual(
              `${label} covers ${change.after}, outside its governing decision result locations.`,
            );
        }
      }
    }
    if (!indexes.length) block(`${label} has no corresponding calculated structural changes.`);
    traceChanges.push(indexes);
    for (const change of trace.idChanges) {
      const a = resolveCandidateLocation(original, change.oldId);
      const b = resolveCandidateLocation(reconciled, change.newId);
      const key = JSON.stringify([change.oldId, change.newId]);
      if (
        'error' in a ||
        'error' in b ||
        change.oldId === change.newId ||
        declaredRenames.has(key) ||
        !('error' in resolveCandidateLocation(reconciled, change.oldId)) ||
        !('error' in resolveCandidateLocation(original, change.newId)) ||
        !covers(before, a.target.pointer) ||
        !covers(after, b.target.pointer) ||
        !comparison.changes.some(
          (item) => item.kind === 'Removed' && item.before === a.target.pointer,
        ) ||
        !comparison.changes.some((item) => item.kind === 'Added' && item.after === b.target.pointer)
      )
        block(
          `${label} declares an invalid or duplicate identifier change ${change.oldId} → ${change.newId}.`,
        );
      else declaredRenames.add(key);
    }
  }
  const uncovered = comparison.changes.flatMap((_, index) =>
    traceByChange.has(index) ? [] : [index],
  );
  if (uncovered.length)
    block(`${uncovered.length} calculated structural change(s) lack traceability.`);

  // Find unambiguous replacements with identical non-identity content in
  // corresponding array siblings. Other semantic renames require review.
  const added = comparison.changes.filter(
    (row) =>
      row.kind === 'Added' &&
      row.identifier &&
      row.after !== null &&
      row.afterNode?.type === 'object',
  );
  for (const removed of comparison.changes.filter(
    (row) =>
      row.kind === 'Removed' &&
      row.identifier &&
      row.before !== null &&
      row.beforeNode?.type === 'object',
  )) {
    const a = resolveCandidateLocation(original, removed.before!);
    if ('error' in a || a.target.row.parent?.node.type !== 'array') continue;
    const owner = comparison.correspondence.get(a.target.row.parent.node.offset);
    const key = signature(original, a.target);
    const matches = added.filter((row) => {
      const b = resolveCandidateLocation(reconciled, row.after!);
      return (
        'target' in b &&
        b.target.row.parent?.node.offset === owner &&
        sameJson(signature(reconciled, b.target), key)
      );
    });
    if (
      matches.length === 1 &&
      !declaredRenames.has(JSON.stringify([removed.identifier, matches[0]!.identifier]))
    )
      block(`Undocumented identifier change ${removed.identifier} → ${matches[0]!.identifier}.`);
    else if (matches.length > 1)
      manual(
        `Multiple replacements resemble removed element ${removed.identifier}. Review identifier continuity.`,
      );
  }

  const reviewed: ReviewedDecision[] = cycle.map((decision) => {
    const result = results.get(decision.id);
    const changes = [...(changesByDecision.get(decision.id) ?? [])];
    if (result?.outcome === 'applied' && !changes.length)
      manual(
        `Decision ${decision.id} is reported applied without any calculated change governed by it.`,
      );
    if (changes.length && result && !['applied', 'partial'].includes(result.outcome))
      manual(
        `Decision ${decision.id} has calculated changes despite the reported ${result.outcome} outcome.`,
      );
    return { decision, result, changes };
  });

  const expectedQuestions = request.intent.questions.filter(questionUnresolved);
  const seenQuestions = new Set<string>();
  for (const question of response.questions) {
    const source = originalQuestions.get(question.questionId);
    if (
      !source ||
      !questionUnresolved(source) ||
      seenQuestions.has(question.questionId) ||
      source.originalText !== question.originalText ||
      source.status !== question.status ||
      source.note !== question.note
    )
      block(
        `Unresolved question ${question.questionId} changes original wording, state, note or identity.`,
      );
    seenQuestions.add(question.questionId);
  }
  for (const question of expectedQuestions)
    if (!seenQuestions.has(question.id))
      block(`Original unresolved question ${question.id} is missing from the response.`);

  const seenRequests = new Set<number>();
  for (const evidence of response.evidenceRequests) {
    if (evidence.originalRequestIndex !== undefined) {
      const index = evidence.originalRequestIndex;
      const source = request.intent.context.evidenceRequests[index];
      if (
        !source ||
        seenRequests.has(index) ||
        source.missingInformation !== evidence.missingInformation
      )
        block(
          `Additional evidence request has an invalid or inconsistent originalRequestIndex ${index}.`,
        );
      seenRequests.add(index);
    }
    for (const id of evidence.questionIds ?? [])
      if (!originalQuestions.has(id))
        block(`Additional evidence request links unknown question ${id}.`);
    for (const id of evidence.decisionIds ?? [])
      if (!historicalAndCurrent.has(id))
        block(`Additional evidence request links non-operative or unknown decision ${id}.`);
  }
  for (const conflict of response.conflicts) {
    for (const id of conflict.decisionIds)
      if (!historicalAndCurrent.has(id))
        block(`Unresolved conflict links non-operative or unknown decision ${id}.`);
    pointers(reconciled, conflict.modelLocations, 'Unresolved conflict', findings);
  }
  if (comparison.changes.length)
    manual(
      'Assess whether each traced change is semantically authorized by its governing decision and explicit scope. Structural checks cannot resolve potential scope conflicts.',
    );

  const scenarios = verificationScenarios(
    original,
    reconciled,
    comparison,
    historicalAndCurrent,
    findings,
  );
  if (request.evolution) {
    const { change, decision } = request.evolution;
    const workflow = 'workflow' in change ? change.workflow : undefined;
    const target = 'ruleId' in change ? [change.ruleId, 'Business rule'] : [change.workflow.id, 'Workflow'];
    for (const [id, category] of [
      target,
      [decision.id, 'Developer decision'],
      ...(workflow?.transitions.map(({ id }) => [id, 'Workflow transition']) ?? []),
    ]) {
      const element = reconciled.semantic.elements.find(
        (item) =>
          item.identifier === id && item.category === category && item.context === 'current',
      );
      if (
        !element ||
        reconciled.semantic
          .outgoing(element)
          .some((item) => item.kind === 'semantic' && item.resolution !== 'resolved')
      )
        block(`The evolved ${category} ${id} has a missing or unresolved declared reference.`);
    }
  }
  return { comparison, findings, reviewed, traceChanges, traceByChange, uncovered, scenarios };
}

function verificationScenarios(
  original: CandidateInspection,
  reconciled: CandidateInspection,
  comparison: ReturnType<typeof compareModelStructure>,
  decisions: ReadonlyMap<string, IntentDecision>,
  findings: ReviewFinding[],
) {
  const read = (model: CandidateInspection, location: string) => {
    const result = resolveCandidateLocation(model, location);
    return 'target' in result && result.target.row.node.type === 'array'
      ? [...entries(result.target.row.node)].flatMap(({ key, node }) => {
          if (node.type !== 'object') return [];
          const fields = new Map(Array.from(entries(node), (item) => [item.key, item.node]));
          const read = (key: string) => fields.get(key)?.value;
          const id = read('id');
          const text = read('scenario') ?? read('description') ?? read('statement');
          const status = read('status') ?? read('targetStatus');
          const basis = read('basis');
          const governing = fields.get('governingDecision');
          const reference =
            governing?.type === 'object'
              ? Object.fromEntries(
                  [...entries(governing)].map((item) => [item.key, item.node.value]),
                )
              : undefined;
          return [
            {
              node,
              location: location + '/' + key,
              id: nonblank(id) ? id : String(key),
              description: typeof text === 'string' ? text : '',
              status: typeof status === 'string' ? status : '',
              basis: typeof basis === 'string' ? basis : '',
              governing: decisionReference(reference) ? reference : undefined,
              invalidGovernor: !!governing && !decisionReference(reference),
            },
          ];
        })
      : [];
  };
  const collections = [
    '/functionalVerificationModel/scenarios',
    '/functionalVerificationModel/tests',
  ];
  const before = collections.flatMap((location) => read(original, location));
  const after = collections.flatMap((location) => read(reconciled, location));
  const priorByAfter = new Map(
    before.map((item) => [comparison.correspondence.get(item.node.offset), item]),
  );
  const scenarios = after.map((item) => {
    const previous = priorByAfter.get(item.node.offset);
    const kind = !previous
      ? 'Added'
      : comparison.changes.some(
            (change) =>
              (change.before !== null && pointerContains(previous.location, change.before)) ||
              (change.after !== null && pointerContains(item.location, change.after)),
          )
        ? 'Modified'
        : 'Unchanged';
    return {
      ...item,
      kind,
      beforeLocation: previous?.location ?? null,
      afterLocation: item.location as string | null,
      reviewKey: item.location,
    };
  });
  const currentOffsets = new Set(after.map((item) => item.node.offset));
  for (const item of before) {
    const next = comparison.correspondence.get(item.node.offset);
    if (next === undefined || !currentOffsets.has(next))
      scenarios.push({
        ...item,
        kind: 'Removed',
        beforeLocation: item.location,
        afterLocation: null,
        reviewKey: 'removed:' + item.location,
      });
  }
  for (const item of scenarios) {
    if (item.kind === 'Removed') continue;
    if (item.basis && 'error' in resolveCandidateLocation(reconciled, item.basis))
      findings.push({
        severity: 'error',
        message: `Verification ${item.id} has unresolved model basis ${item.basis}.`,
      });
    if (
      item.invalidGovernor ||
      (item.governing &&
        decisions.get(item.governing.decisionId)?.revision !== item.governing.revision)
    )
      findings.push({
        severity: 'error',
        message: `Verification ${item.id} has a non-operative, invalid or wrong-revision governing decision.`,
      });
    if (
      item.kind !== 'Unchanged' &&
      /^(?:passed|executed|successful|verified|verifiedoriginal|tested)$/.test(
        item.status.toLowerCase().replace(/[^a-z]/g, ''),
      )
    )
      findings.push({
        severity: 'error',
        message: `Verification ${item.id} claims test execution or a verified outcome.`,
      });
  }
  return scenarios;
}

export type ReconciliationAnalysis = ReturnType<typeof analyzeReconciliation>;
