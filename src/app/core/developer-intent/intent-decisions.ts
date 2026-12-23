import { resolveCandidateLocation } from '../ai-workspace/candidate-review/candidate-inspection';
import type { EvidenceReference } from '../ai-workspace/candidate-review/embedded-evidence';
import type { ReviewFinding } from '../ai-workspace/candidate-review/review-response';
import type { IntentContext, IntentQuestion } from './intent-context';

export const decisionTypes = [
  'Preserve',
  'Change',
  'Exclude',
  'Add',
  'Constraint',
  'Clarification',
] as const;
export type DecisionType = (typeof decisionTypes)[number];
export const decisionStatuses = ['Draft', 'Proposed', 'Approved', 'Rejected', 'Deferred'] as const;
export const editableStatuses = ['Draft', 'Proposed', 'Rejected', 'Deferred'] as const;
export type DecisionStatus = (typeof decisionStatuses)[number];
export const constraintCategories = [
  'Functional',
  'Architecture',
  'Data',
  'Security',
  'External contracts',
  'User interface',
  'Performance',
  'Operational',
  'Verification',
  'Other',
] as const;
export const questionStatuses = ['Open', 'Answered', 'Deferred', 'Not applicable'] as const;
export type QuestionStatus = (typeof questionStatuses)[number];

export interface QuestionReview {
  readonly status: QuestionStatus;
  readonly note: string;
}

export const unanswered: QuestionReview = Object.freeze({ status: 'Open', note: '' });

export interface DecisionFields {
  readonly title: string;
  readonly type: DecisionType;
  readonly statement: string;
  readonly rationale: string;
  readonly questionIds: readonly string[];
  readonly modelLocations: readonly string[];
  readonly evidenceReferences: readonly EvidenceReference[];
  readonly relatedDecisionIds: readonly string[];
  readonly scopeTarget: string;
  readonly constraintCategory: (typeof constraintCategories)[number] | null;
  readonly constraintScope: string;
}

export interface IntentDecision extends DecisionFields {
  readonly id: string;
  readonly revision: number;
  readonly featureId: string;
  readonly status: DecisionStatus;
}

export interface DecisionHistory {
  readonly sequence: number;
  readonly decisionId: string;
  readonly revision: number;
  readonly event:
    'Created' | 'Edited' | 'Status changed' | 'Approved' | 'Approval withdrawn' | 'Deleted';
  readonly previousStatus: DecisionStatus | null;
  readonly snapshot: IntentDecision | null;
}

export function decisionHistoryEntry(
  sequence: number,
  next: IntentDecision | null,
  event: DecisionHistory['event'],
  before: IntentDecision | null,
): DecisionHistory {
  return Object.freeze({
    sequence,
    decisionId: (next ?? before)!.id,
    revision: next?.revision ?? before!.revision + 1,
    event,
    previousStatus: before?.status ?? null,
    snapshot: next,
  });
}

export type QuestionReviews = Readonly<Record<string, QuestionReview>>;

export const scopeActions = {
  Add: 'Add functionality',
  Exclude: 'Remove functionality',
  Change: 'Change functionality',
  Constraint: 'Add restriction',
} as const;

export function scopeProposal(decision: IntentDecision) {
  const action = Object.hasOwn(scopeActions, decision.type)
    ? scopeActions[decision.type as keyof typeof scopeActions]
    : null;
  return action && decision.scopeTarget.trim()
    ? { decisionId: decision.id, action, target: decision.scopeTarget, status: decision.status }
    : null;
}

const active = (decision: IntentDecision) =>
  decision.status !== 'Rejected' && decision.status !== 'Deferred';
const normalized = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
const distinct = <T>(values: readonly T[], key: (value: T) => string) =>
  new Set(values.map(key)).size === values.length;

export function relatedQuestions(question: IntentQuestion, decisions: readonly IntentDecision[]) {
  return decisions.filter((decision) => decision.questionIds.includes(question.id));
}

export function questionIssue(
  question: IntentQuestion,
  review: QuestionReview,
  decisions: readonly IntentDecision[],
): string {
  if (review.status === 'Deferred' || review.status === 'Not applicable')
    return review.note.trim() ? '' : 'Record the reason for this question status.';
  if (
    review.status === 'Answered' &&
    !review.note.trim() &&
    !relatedQuestions(question, decisions).some((item) => active(item) && item.statement.trim())
  )
    return 'An answered question needs a resolution note or a linked decision with a statement.';
  return '';
}

export function approvalRequirements(decision: IntentDecision): string[] {
  return [
    ...(!decision.title.trim() ? ['Enter a title.'] : []),
    ...(!decision.statement.trim() ? ['Enter a decision statement.'] : []),
    ...(!decision.rationale.trim() ? ['Enter rationale.'] : []),
    ...(decision.type === 'Constraint' &&
    (!decision.constraintCategory || !decision.constraintScope.trim())
      ? ['Choose a constraint category and describe its scope.']
      : []),
  ];
}

function oppositeScope(left: IntentDecision, right: IntentDecision): boolean {
  return (
    ((left.type === 'Add' && right.type === 'Exclude') ||
      (left.type === 'Exclude' && right.type === 'Add')) &&
    !!left.scopeTarget.trim() &&
    normalized(left.scopeTarget) === normalized(right.scopeTarget)
  );
}

export function decisionFindings(
  context: IntentContext,
  decision: IntentDecision,
  decisions: readonly IntentDecision[],
): ReviewFinding[] {
  const errors: string[] = [];
  if (
    !/^DI-[0-9]{3,}$/.test(decision.id) ||
    decision.featureId !== context.request.evidence.featureScope.identifier
  )
    errors.push('Decision identity or feature association is invalid.');
  if (!decisionTypes.includes(decision.type) || !decisionStatuses.includes(decision.status))
    errors.push('Decision type or status is invalid.');
  if (
    decision.type !== 'Constraint' &&
    (decision.constraintCategory !== null || decision.constraintScope)
  )
    errors.push('Constraint fields require the Constraint decision type.');
  if (decision.constraintCategory && !constraintCategories.includes(decision.constraintCategory))
    errors.push('Constraint category is invalid.');
  if (decision.scopeTarget.trim() && !scopeProposal(decision))
    errors.push('This decision type cannot declare a scope change.');
  if (
    !distinct(decision.questionIds, String) ||
    !distinct(decision.modelLocations, String) ||
    !distinct(decision.relatedDecisionIds, String) ||
    !distinct(decision.evidenceReferences, (value) => JSON.stringify(value))
  )
    errors.push('Remove duplicate explicit links.');
  for (const id of decision.questionIds)
    if (!context.questions.some((question) => question.id === id))
      errors.push(`Unknown question ${id}.`);
  for (const id of decision.relatedDecisionIds)
    if (id === decision.id || !decisions.some((item) => item.id === id))
      errors.push(`Invalid related decision ${id}.`);
  for (const location of decision.modelLocations) {
    const result = resolveCandidateLocation(context.candidate, location);
    if ('error' in result) errors.push(`Candidate link ${location || '(root)'} · ${result.error}`);
  }
  for (const reference of decision.evidenceReferences)
    errors.push(
      ...context
        .resolveEvidence(reference)
        .errors.map((error) => `Evidence ${reference.evidenceId} · ${error}`),
    );
  if (decision.status === 'Approved') {
    errors.push(...approvalRequirements(decision));
    const conflict = decisions.find(
      (item) =>
        item.id !== decision.id && item.status === 'Approved' && oppositeScope(decision, item),
    );
    if (conflict)
      errors.push(
        `Approved decision ${conflict.id} declares the opposite operation on the same explicit scope target.`,
      );
  }
  const findings = errors.map((message): ReviewFinding => ({
    severity: 'error',
    message: `${decision.id} · ${message}`,
  }));
  const scope = context.request.evidence.featureScope;
  if (active(decision) && decision.scopeTarget.trim()) {
    const target = normalized(decision.scopeTarget);
    const alreadyDeclared =
      (decision.type === 'Add' && scope.included.some((item) => normalized(item) === target)) ||
      (decision.type === 'Exclude' && scope.excluded.some((item) => normalized(item) === target));
    if (alreadyDeclared)
      findings.push({
        severity: 'warning',
        message: `${decision.id} · The scope target already appears in the corresponding original scope list.`,
      });
  }
  return findings;
}

export function validateIntent(
  context: IntentContext,
  decisions: readonly IntentDecision[],
  reviews: QuestionReviews,
): ReviewFinding[] {
  const findings = [...context.findings];
  for (const question of context.questions) {
    const issue = questionIssue(question, reviews[question.id] ?? unanswered, decisions);
    if (issue) findings.push({ severity: 'error', message: `${question.id} · ${issue}` });
  }
  for (const [index, left] of decisions.entries()) {
    findings.push(...decisionFindings(context, left, decisions));
    for (const right of decisions.slice(index + 1)) {
      if (!active(left) || !active(right)) continue;
      const sharedContext =
        left.questionIds.some((id) => right.questionIds.includes(id)) ||
        left.modelLocations.some((location) => right.modelLocations.includes(location));
      const opposingKinds =
        [left.type, right.type].includes('Preserve') &&
        ([left.type, right.type].includes('Change') || [left.type, right.type].includes('Exclude'));
      if (oppositeScope(left, right) || (sharedContext && opposingKinds))
        findings.push({
          severity: 'manual',
          message: `${left.id} and ${right.id} propose potentially conflicting intent for a shared explicit target. Review both statements.`,
        });
    }
  }
  return findings;
}
