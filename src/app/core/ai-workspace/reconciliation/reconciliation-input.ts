import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { importIntentContext, type IntentContext } from '../../developer-intent/intent-context';
import {
  questionStatuses,
  relatedQuestions,
  scopeProposal,
  validateIntent,
  type IntentDecision,
  type QuestionReview,
  type QuestionStatus,
} from '../../developer-intent/intent-decisions';
import { sha256 } from '../../sha256';
import {
  checksum,
  isObject,
  nonblank,
  positive,
  readJsonArtifact,
  strings,
  type JsonArtifact,
} from '../artifact-json';
import type { ReviewFinding } from '../candidate-review/review-response';
import { readDecision, sameJson, validateDecisionHistory } from './intent-decision-history';

export interface ReconciliationQuestion {
  readonly id: string;
  readonly originalQuestionIndex: number;
  readonly originalText: string;
  readonly status: QuestionStatus;
  readonly note: string;
  readonly decisionIds: readonly string[];
}

export type ScopeProposal = NonNullable<ReturnType<typeof scopeProposal>>;
export interface UnresolvedDependency {
  readonly decisionId: string;
  readonly revision: number;
  readonly kind: 'question' | 'related decision';
  readonly targetId: string;
  readonly targetStatus: string;
}

export interface ReconciliationInput {
  readonly artifact: JsonArtifact;
  readonly packageId: string;
  readonly declaredReviewSha256: string;
  readonly context: IntentContext;
  readonly decisions: readonly IntentDecision[];
  readonly questions: readonly ReconciliationQuestion[];
  readonly proposals: readonly ScopeProposal[];
  readonly historyCount: number;
  readonly dependencies: readonly UnresolvedDependency[];
  readonly findings: readonly ReviewFinding[];
}

export const questionUnresolved = (question: ReconciliationQuestion): boolean =>
  question.status === 'Open' || question.status === 'Deferred';

function unresolvedDependencies(
  decisions: readonly IntentDecision[],
  questions: readonly ReconciliationQuestion[],
): readonly UnresolvedDependency[] {
  const unresolved = new Map(
    questions.filter(questionUnresolved).map((item) => [item.id, item.status]),
  );
  const nonOperative = new Map(
    decisions.filter((item) => item.status !== 'Approved').map((item) => [item.id, item.status]),
  );
  const dependencies: UnresolvedDependency[] = [];
  for (const { id, revision, status, questionIds, relatedDecisionIds } of decisions) {
    if (status !== 'Approved') continue;
    for (const targetId of questionIds) {
      const targetStatus = unresolved.get(targetId);
      if (targetStatus)
        dependencies.push(
          Object.freeze({ decisionId: id, revision, kind: 'question', targetId, targetStatus }),
        );
    }
    for (const targetId of relatedDecisionIds) {
      const targetStatus = nonOperative.get(targetId);
      if (targetStatus)
        dependencies.push(
          Object.freeze({
            decisionId: id,
            revision,
            kind: 'related decision',
            targetId,
            targetStatus,
          }),
        );
    }
  }
  return Object.freeze(dependencies);
}

function findingsList(raw: unknown): raw is readonly ReviewFinding[] {
  return (
    Array.isArray(raw) &&
    raw.every(
      (item) =>
        isObject(item) &&
        ['error', 'warning', 'manual'].some((state) => state === item['severity']) &&
        nonblank(item['message']),
    )
  );
}

export async function importReconciliationInput(
  blob: Blob,
  filename: string,
): Promise<ReconciliationInput> {
  const artifact = await readJsonArtifact(blob, filename, 'Developer Intent Package');
  const { packageId, candidateReview, ...manifest } = artifact.data;
  if (manifest['packageType'] !== 'jframework-developer-intent')
    throw new Error('Choose a JFramework Developer Intent Package.');
  if (manifest['formatVersion'] !== '0.1')
    throw new Error('Unsupported Developer Intent Package version. Studio supports version 0.1.');
  const calculatedId = 'DIP-' + (await sha256(new TextEncoder().encode(JSON.stringify(manifest))));
  if (packageId !== calculatedId)
    throw new Error(
      'Developer Intent Package ID disagrees with the calculated MVP 11 manifest identity.',
    );

  const reviewIdentity = manifest['candidateReviewIdentity'];
  if (
    !isObject(reviewIdentity) ||
    !nonblank(reviewIdentity['filename']) ||
    !positive(reviewIdentity['byteSize']) ||
    !checksum(reviewIdentity['originalBytesSha256']) ||
    reviewIdentity['formatVersion'] !== '0.1'
  )
    throw new Error('Invalid declared Candidate Review Package identity.');
  const root = parseTree(artifact.text);
  const reviewNode = root && findNodeAtLocation(root, ['candidateReview']);
  if (!isObject(candidateReview) || reviewNode?.type !== 'object')
    throw new Error('The intent package is missing its embedded Candidate Review Package.');
  const reviewBytes = new Blob([
    artifact.text.slice(reviewNode.offset, reviewNode.offset + reviewNode.length),
  ]);
  if (reviewBytes.size > reviewIdentity['byteSize'])
    throw new Error(
      'The embedded Candidate Review Package exceeds its declared original byte size.',
    );
  const context = await importIntentContext(reviewBytes, reviewIdentity['filename']);
  if (
    !sameJson(manifest['requestIdentity'], context.requestIdentity) ||
    !sameJson(manifest['responseIdentity'], context.responseIdentity)
  )
    throw new Error(
      'Declared request or response identity differs from the embedded Candidate Review Package.',
    );
  if (
    !sameJson(manifest['candidateIdentity'], {
      status: context.response.status,
      extractedJsonSha256: context.candidateSha256,
    })
  )
    throw new Error('Candidate identity disagrees with the exact embedded candidate JSON.');
  const scope = context.request.evidence.featureScope;
  if (!sameJson(manifest['feature'], { identifier: scope.identifier, name: scope.name }))
    throw new Error('Feature identity differs from the original developer-declared scope.');

  const rawDecisions = manifest['decisions'];
  if (!Array.isArray(rawDecisions)) throw new Error('Developer decisions must be an array.');
  const decisions = Object.freeze(rawDecisions.map((raw) => readDecision(raw, scope.identifier)));
  if (new Set(decisions.map((item) => item.id)).size !== decisions.length)
    throw new Error('Developer decision IDs must be unique.');
  if (
    !sameJson(
      manifest['constraintDecisionIds'],
      decisions.filter((item) => item.type === 'Constraint').map((item) => item.id),
    )
  )
    throw new Error('Constraint decision IDs must match the decisions typed Constraint.');

  const rawQuestions = manifest['questions'];
  if (!Array.isArray(rawQuestions) || rawQuestions.length !== context.questions.length)
    throw new Error('The intent package must preserve all original response questions.');
  const reviews: Record<string, QuestionReview> = {};
  const questions = Object.freeze(
    context.questions.map((question) => {
      const raw = rawQuestions[question.index];
      if (
        !isObject(raw) ||
        raw['id'] !== question.id ||
        raw['originalQuestionIndex'] !== question.index ||
        raw['originalText'] !== question.text ||
        !questionStatuses.some((status) => status === raw['status']) ||
        typeof raw['note'] !== 'string' ||
        !sameJson(
          raw['decisionIds'],
          relatedQuestions(question, decisions).map((item) => item.id),
        )
      )
        throw new Error(
          `Question ${question.id} disagrees with its original wording, provenance, state or decision links.`,
        );
      const value = raw as unknown as ReconciliationQuestion;
      reviews[question.id] = value;
      return value;
    }),
  );
  if (
    !sameJson(
      manifest['unresolvedQuestionIds'],
      questions.filter(questionUnresolved).map((item) => item.id),
    )
  )
    throw new Error('Unresolved question IDs disagree with the recorded question statuses.');

  const proposals = Object.freeze(
    decisions.flatMap((item) => scopeProposal(item) ?? []).map((item) => Object.freeze(item)),
  );
  if (!sameJson(manifest['scopeChangeProposals'], proposals))
    throw new Error(
      'Scope proposals disagree with explicit decision targets, types or approval statuses.',
    );

  const independent = validateIntent(context, decisions, reviews);
  const errors = independent.filter((item) => item.severity === 'error');
  if (errors.length)
    throw new Error(
      'Developer intent integrity failed. ' + errors.map((item) => item.message).join(' '),
    );
  const historyCount = validateDecisionHistory(manifest['decisionHistory'], context, decisions);

  const summary = manifest['validationSummary'];
  if (
    !isObject(summary) ||
    summary['blockingFindings'] !== 0 ||
    !findingsList(summary['findings']) ||
    summary['findings'].some((finding) => finding.severity === 'error') ||
    !sameJson(
      manifest['unresolvedConflicts'],
      summary['findings'].filter((item) => item.severity === 'manual'),
    ) ||
    !strings(manifest['knownLimitations'])
  )
    throw new Error(
      'Invalid declared intent validation summary, unresolved conflicts or limitations.',
    );
  const findings = [...independent];
  for (const item of summary['findings']) {
    if (
      !findings.some(
        (finding) => finding.severity === item.severity && finding.message === item.message,
      )
    )
      findings.push({ ...item, message: 'Imported review · ' + item.message });
  }

  return Object.freeze({
    artifact,
    packageId,
    declaredReviewSha256: reviewIdentity['originalBytesSha256'],
    context,
    decisions,
    questions,
    proposals,
    historyCount,
    dependencies: unresolvedDependencies(decisions, questions),
    findings: Object.freeze(findings),
  });
}
