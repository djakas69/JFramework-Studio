import type { ReviewFinding } from '../ai-workspace/candidate-review/review-response';
import { sha256 } from '../sha256';
import type { IntentContext } from './intent-context';
import {
  relatedQuestions,
  scopeProposal,
  unanswered,
  type DecisionHistory,
  type IntentDecision,
  type QuestionReviews,
} from './intent-decisions';

export const intentLimitations = [
  'Decision approval records an explicit developer declaration. It does not approve the candidate, working model, feature or implementation readiness.',
  'Developer intent, AI interpretations and observed technical evidence remain separate. Locator checks cannot establish whether a claim is supported.',
  'Scope checks use explicit fields and links. Natural-language conflicts require developer review.',
  'Decision history records this page session without authentication or a tamper-proof audit trail.',
] as const;

export async function serializeIntent(
  context: IntentContext,
  decisions: readonly IntentDecision[],
  reviews: QuestionReviews,
  history: readonly DecisionHistory[],
  findings: readonly ReviewFinding[],
) {
  const originalScope = context.request.evidence.featureScope;
  const questions = context.questions.map((question) => ({
    id: question.id,
    originalQuestionIndex: question.index,
    originalText: question.text,
    ...(reviews[question.id] ?? unanswered),
    decisionIds: relatedQuestions(question, decisions).map((decision) => decision.id),
  }));
  const manifest = {
    packageType: 'jframework-developer-intent',
    formatVersion: '0.1',
    feature: { identifier: originalScope.identifier, name: originalScope.name },
    candidateReviewIdentity: {
      filename: context.artifact.filename,
      byteSize: context.artifact.byteSize,
      originalBytesSha256: context.artifact.sha256,
      formatVersion: '0.1',
    },
    requestIdentity: context.requestIdentity,
    responseIdentity: context.responseIdentity,
    candidateIdentity: {
      status: context.response.status,
      extractedJsonSha256: context.candidateSha256,
    },
    questions,
    decisions,
    constraintDecisionIds: decisions
      .filter((item) => item.type === 'Constraint')
      .map((item) => item.id),
    decisionHistory: history,
    scopeChangeProposals: decisions.flatMap((decision) => scopeProposal(decision) ?? []),
    unresolvedQuestionIds: questions
      .filter((item) => item.status === 'Open' || item.status === 'Deferred')
      .map((item) => item.id),
    unresolvedConflicts: findings.filter((item) => item.severity === 'manual'),
    validationSummary: {
      findings,
      blockingFindings: findings.filter((item) => item.severity === 'error').length,
    },
    knownLimitations: intentLimitations,
  };
  const id = 'DIP-' + (await sha256(new TextEncoder().encode(JSON.stringify(manifest))));
  const text =
    JSON.stringify({ packageId: id, ...manifest }, null, 2).slice(0, -2) +
    `,\n  "candidateReview": ${context.artifact.text.trim()}\n}\n`;
  const base = originalScope.identifier
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .slice(0, 80)
    .replace(/^[.-]+|[.-]+$/g, '');
  const safe =
    !base || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(base)
      ? 'feature-' + base
      : base;
  return Object.freeze({
    id,
    filename: safe + '.developer-intent.v0.1.json',
    blob: new Blob([text], { type: 'application/json' }),
  });
}
