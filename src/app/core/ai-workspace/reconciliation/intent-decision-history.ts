import type { IntentContext } from '../../developer-intent/intent-context';
import {
  constraintCategories,
  decisionFindings,
  decisionStatuses,
  decisionTypes,
  type IntentDecision,
} from '../../developer-intent/intent-decisions';
import { isObject, nonblank, positive, strings } from '../artifact-json';

export function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left))
    return (
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameJson(item, right[index]))
    );
  return (
    isObject(left) &&
    isObject(right) &&
    Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]))
  );
}

export function readDecision(raw: unknown, featureId: string): IntentDecision {
  if (!isObject(raw)) throw new Error('Decision records must be JSON objects.');
  const {
    id,
    revision,
    type,
    status,
    title,
    statement,
    rationale,
    questionIds,
    modelLocations,
    evidenceReferences,
    relatedDecisionIds,
    scopeTarget,
    constraintCategory,
    constraintScope,
  } = raw;
  if (
    !nonblank(id) ||
    !/^DI-[0-9]{3,}$/.test(id) ||
    !positive(revision) ||
    raw['featureId'] !== featureId ||
    !decisionTypes.some((item) => item === type) ||
    !decisionStatuses.some((item) => item === status) ||
    typeof title !== 'string' ||
    typeof statement !== 'string' ||
    typeof rationale !== 'string' ||
    !strings(questionIds) ||
    !strings(modelLocations) ||
    !strings(relatedDecisionIds) ||
    typeof scopeTarget !== 'string' ||
    typeof constraintScope !== 'string' ||
    (constraintCategory !== null &&
      !constraintCategories.some((item) => item === constraintCategory)) ||
    (type !== 'Constraint' && (constraintCategory !== null || constraintScope !== '')) ||
    !Array.isArray(evidenceReferences) ||
    !evidenceReferences.every(
      (item) =>
        isObject(item) &&
        typeof item['evidenceId'] === 'string' &&
        typeof item['baselineSha256'] === 'string' &&
        typeof item['startLine'] === 'number' &&
        typeof item['endLine'] === 'number',
    )
  )
    throw new Error(
      `Decision ${typeof id === 'string' ? id : '(missing ID)'} has invalid fields or evidence range types.`,
    );
  return raw as unknown as IntentDecision;
}

function fields(decision: IntentDecision) {
  const { revision: _revision, status: _status, ...content } = decision;
  return content;
}

export function validateDecisionHistory(
  history: unknown,
  context: IntentContext,
  decisions: readonly IntentDecision[],
): number {
  if (!Array.isArray(history)) throw new Error('Decision history must be an array.');
  const live = new Map<string, IntentDecision>();
  let nextId = 1;
  for (const [index, raw] of history.entries()) {
    const fail = (reason: string): never => {
      throw new Error(`Decision history record ${index + 1} · ${reason}`);
    };
    if (!isObject(raw)) return fail('Expected a JSON object.');
    const { sequence, decisionId, revision, event, previousStatus, snapshot } = raw;
    if (sequence !== index + 1 || typeof decisionId !== 'string' || !positive(revision))
      return fail('Invalid sequence, decision identity or revision.');
    const previous = live.get(decisionId);
    if (event === 'Created') {
      const expected = 'DI-' + String(nextId++).padStart(3, '0');
      if (previous || decisionId !== expected || revision !== 1 || previousStatus !== null)
        return fail('Created records must start a new sequential decision ID at revision 1.');
    } else if (
      !previous ||
      revision !== previous.revision + 1 ||
      previousStatus !== previous.status
    ) {
      return fail('History must follow the prior revision and status of a live decision.');
    }

    if (event === 'Deleted') {
      if (
        snapshot !== null ||
        previous?.status === 'Approved' ||
        [...live.values()].some(
          (item) => item.id !== decisionId && item.relatedDecisionIds.includes(decisionId),
        )
      )
        return fail('Deletion requires a non-approved, unreferenced decision and a null snapshot.');
      live.delete(decisionId);
      continue;
    }

    const next = readDecision(snapshot, context.request.evidence.featureScope.identifier);
    if (next.id !== decisionId || next.revision !== revision)
      return fail('The decision snapshot does not match the record identity and revision.');
    const contentChanged = !!previous && !sameJson(fields(previous), fields(next));
    switch (event) {
      case 'Created':
        if (next.status !== 'Draft') return fail('A new decision must start in Draft.');
        break;
      case 'Edited':
        if (
          !contentChanged ||
          next.status !== (previous?.status === 'Approved' ? 'Proposed' : previous?.status)
        )
          return fail('Edits must change decision content and revoke any previous approval.');
        break;
      case 'Status changed':
        if (
          contentChanged ||
          previous?.status === 'Approved' ||
          next.status === 'Approved' ||
          next.status === previous?.status
        )
          return fail(
            'Status changes must preserve content and use the explicit approval lifecycle.',
          );
        break;
      case 'Approved': {
        if (
          contentChanged ||
          next.status !== 'Approved' ||
          (previous?.status !== 'Draft' && previous?.status !== 'Proposed')
        )
          return fail('Approval requires a Draft or Proposed decision with unchanged content.');
        const issues = decisionFindings(context, next, [...live.values()]).filter(
          (finding) => finding.severity === 'error',
        );
        if (issues.length) return fail(issues[0]!.message);
        break;
      }
      case 'Approval withdrawn':
        if (contentChanged || previous?.status !== 'Approved' || next.status !== 'Proposed')
          return fail(
            'Withdrawal must move an Approved decision to Proposed with unchanged content.',
          );
        break;
      default:
        return fail('Unsupported decision history event.');
    }
    live.set(decisionId, next);
  }
  if (
    live.size !== decisions.length ||
    decisions.some((item) => !sameJson(item, live.get(item.id)))
  )
    throw new Error(
      'Current decisions do not match their latest history revisions and approval states.',
    );
  return history.length;
}
