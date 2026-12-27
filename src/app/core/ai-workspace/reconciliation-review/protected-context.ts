import type { CandidateInspection } from '../candidate-review/candidate-inspection';
import { declaredEvidence } from '../../analysis/baseline-evidence';
import {
  candidatePointer,
  resolveCandidateLocation,
} from '../candidate-review/candidate-inspection';
import { entries } from '../../model/json-model';
import { isObject } from '../artifact-json';
import { sameJson } from '../reconciliation/intent-decision-history';
import type { ReviewReconciliationRequest } from './review-request';
import type { ReviewReconciliationResponse } from './review-response';
import { pointerContains, type ModelComparison } from './model-comparison';
import type { ReviewFinding } from '../candidate-review/review-response';

const protectedPaths = [
  '/featureScope',
  '/traceability',
  '/legacyModel',
  '/runtimeEvidence',
  '/interpretationPolicy/sourceFacts',
  '/metadata/baseline',
  '/metadata/feature',
  '/metadata/featureIdentifier',
  '/metadata/sourceTechnology',
  '/metadata/targetTechnology',
  '/metadata/principles',
];

function capturesSource(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    [
      'observedsourcefact',
      'sourcefact',
      'historicalobservation',
      'legacyobservation',
      'aiinterpretation',
      'interpretation',
    ].includes(value.toLowerCase().replace(/[^a-z]/g, ''))
  );
}

export function validateProtectedContext(
  request: ReviewReconciliationRequest,
  response: ReviewReconciliationResponse,
  comparison: ModelComparison,
): ReviewFinding[] {
  const original = request.intent.context.candidate;
  const reconciled = response.candidate;
  const findings = checkProtectedModels(original, reconciled, comparison);
  const block = (message: string) => findings.push({ severity: 'error', message });
  const protectedTraceTargets = new Set<number>();
  for (const trace of request.intent.context.traces) {
    if (trace.modelLocation === null || !trace.target) continue;
    const next = resolveCandidateLocation(reconciled, trace.modelLocation);
    if (
      'error' in next ||
      comparison.correspondence.get(trace.target.row.node.offset) !== next.target.row.node.offset
    ) {
      block(`Original trace ${trace.index + 1} no longer points to its original model value.`);
      continue;
    }
    if (protectedTraceTargets.has(trace.target.row.node.offset)) continue;
    protectedTraceTargets.add(trace.target.row.node.offset);
    if (
      comparison.changes.some(
        (change) =>
          (change.before !== null && pointerContains(trace.target!.pointer, change.before)) ||
          (change.after !== null && pointerContains(next.target.pointer, change.after)),
      )
    )
      block(`Original traced source value changed at ${trace.target.pointer || '(root)'}.`);
  }

  const model = response.artifact.data['reconciledCandidateModel'];
  const metadata = isObject(model) ? model['metadata'] : undefined;
  const readiness = isObject(model) ? model['implementationReadiness'] : undefined;
  if (!isObject(metadata) || metadata['status'] !== 'candidate')
    block('Reconciled metadata.status must remain candidate.');
  if (readiness !== undefined && !isObject(readiness))
    block('Implementation readiness must be an object when supplied.');
  for (const value of [metadata, readiness, model]) {
    if (!isObject(value)) continue;
    for (const flag of [
      'approvalEstablished',
      'modelApprovalEstablished',
      'approved',
      'readinessEstablished',
      'implementationReadinessEstablished',
      'implementationReady',
      'productionReady',
      'productionReadinessEstablished',
    ]) {
      if (Object.hasOwn(value, flag) && value[flag] !== false)
        block(`Reconciled candidate claims approval or readiness through ${flag}.`);
    }
  }
  if (
    isObject(readiness) &&
    typeof readiness['status'] === 'string' &&
    /^(ready|approved|implementationready|productionready|readyforimplementation|approvedforimplementation)$/.test(
      readiness['status'].toLowerCase().replace(/[^a-z]/g, ''),
    )
  )
    block('Reconciled implementation readiness status asserts approval or readiness.');

  const intent = isObject(model) ? model['developerIntent'] : undefined;
  if (isObject(intent) && Object.hasOwn(intent, 'decisions')) {
    const supplied = intent['decisions'];
    const operative = new Map(
      request.intent.decisions
        .filter((item) => item.status === 'Approved')
        .map((item) => [item.id, item]),
    );
    if (!Array.isArray(supplied))
      block('Candidate developerIntent.decisions must be an array when supplied.');
    else
      for (const row of supplied) {
        const expected =
          isObject(row) && typeof row['id'] === 'string' ? operative.get(row['id']) : undefined;
        if (
          !expected ||
          !isObject(row) ||
          row['revision'] !== expected.revision ||
          Object.entries(expected).some(
            ([key, value]) => Object.hasOwn(row, key) && !sameJson(row[key], value),
          )
        )
          block(
            'A candidate developer-intent declaration does not match an approved decision revision.',
          );
      }
  }
  if (isObject(intent) && Object.hasOwn(intent, 'scopeChangeProposals')) {
    const proposals = intent['scopeChangeProposals'];
    if (
      !Array.isArray(proposals) ||
      proposals.some(
        (proposal) =>
          !isObject(proposal) ||
          !request.intent.proposals.some(
            (expected) =>
              expected.status === 'Approved' &&
              Object.entries(expected).every(([key, value]) => sameJson(proposal[key], value)),
          ),
      )
    )
      block('Candidate contains a scope proposal without matching explicit approval.');
  }
  return findings;
}

export function checkProtectedModels(
  original: CandidateInspection,
  reconciled: CandidateInspection,
  comparison: ModelComparison,
) {
  const findings: ReviewFinding[] = [];
  const block = (message: string) => findings.push({ severity: 'error', message });
  for (const path of protectedPaths) {
    if (
      comparison.reorderedArrays.some((location) => pointerContains(path, location)) ||
      comparison.changes.some((change) =>
        [change.before, change.after].some(
          (value) =>
            value !== null && (pointerContains(path, value) || pointerContains(value, path)),
        ),
      )
    )
      block(`Protected original context changed at ${path}.`);
  }
  for (const { node } of original.rowsByOffset.values()) {
    if (node.type !== 'object') continue;
    const historical = [...entries(node)].some(
      (item) => item.key === 'classification' && capturesSource(item.node.value),
    );
    if (!historical) continue;
    const path = candidatePointer(original.rowsByOffset.get(node.offset)!);
    const next = comparison.correspondence.get(node.offset);
    const target = next === undefined ? undefined : reconciled.rowsByOffset.get(next);
    if (
      !target ||
      comparison.changes.some(
        (change) =>
          (change.before !== null && pointerContains(path, change.before)) ||
          (change.after !== null && pointerContains(candidatePointer(target), change.after)),
      )
    ) {
      block(`Observed or interpretive source context changed at ${path || '(root)'}.`);
    }
  }
  const oldOffsets = new Set(comparison.correspondence.values());
  for (const row of reconciled.rowsByOffset.values()) {
    if (
      row.node.type === 'object' &&
      !oldOffsets.has(row.node.offset) &&
      [...entries(row.node)].some(
        (item) => item.key === 'classification' && capturesSource(item.node.value),
      )
    )
      block(
        `New source or historical assertion at ${candidatePointer(row)} requires a separate evidence workflow.`,
      );
  }

  for (const locator of declaredEvidence(original.model.root, '$')) {
    const next = comparison.correspondence.get(locator.offset);
    const before = original.rowsByOffset.get(locator.offset);
    const after = next === undefined ? undefined : reconciled.rowsByOffset.get(next);
    if (
      !before ||
      !after ||
      comparison.changes.some(
        (change) =>
          (change.before !== null && pointerContains(candidatePointer(before), change.before)) ||
          (change.after !== null && pointerContains(candidatePointer(after), change.after)),
      )
    )
      block(`Original model evidence link changed at ${locator.path}.`);
  }
  return findings;
}
