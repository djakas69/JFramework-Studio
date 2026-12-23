import { sha256 } from '../../sha256';
import type { ReviewReconciliationRequest } from './review-request';
import type { ReviewReconciliationResponse } from './review-response';
import type { ReconciliationAnalysis } from './review-analysis';

export const assessmentStatuses = [
  'Not reviewed',
  'Accepted',
  'Needs correction',
  'Rejected',
] as const;
export type AssessmentStatus = (typeof assessmentStatuses)[number];
export interface Assessment {
  readonly status: AssessmentStatus;
  readonly note: string;
}
export const initialAssessment: Assessment = Object.freeze({ status: 'Not reviewed', note: '' });

export const reviewLimitations = [
  'Candidate acceptance is for further development and review only. Model approval, production readiness and implementation readiness remain unestablished.',
  'Structural differences, locators and decision revisions do not establish that a change semantically follows intent.',
  'Functional verification scenarios and their developer assessments record review context. Studio has not executed tests.',
  'Standalone candidate JSON may rely on traceability and provenance in the complete review package.',
] as const;

export interface ReviewDownload {
  readonly filename: string;
  readonly blob: Blob;
}
export interface ReviewExport {
  readonly packageId: string;
  readonly review: ReviewDownload;
  readonly candidate: ReviewDownload;
}

export function reconciliationReviewManifest(
  request: ReviewReconciliationRequest,
  response: ReviewReconciliationResponse,
  analysis: ReconciliationAnalysis,
  decisionAssessments: Readonly<Record<string, Assessment>>,
  verificationAssessments: Readonly<Record<string, Assessment>>,
  issueNotes: Readonly<Record<string, string>>,
) {
  const identity = ({ filename, sha256, byteSize }: ReviewReconciliationRequest['artifact']) => ({
    filename,
    originalBytesSha256: sha256,
    byteSize,
  });
  return {
    packageType: 'jframework-model-reconciliation-review',
    formatVersion: '0.1',
    requestId: request.requestId,
    requestIdentity: identity(request.artifact),
    responseIdentity: identity(response.artifact),
    calculatedComparison: {
      records: analysis.comparison.records.map(
        ({ beforeNode: _before, afterNode: _after, ...item }) => item,
      ),
      counts: {
        added: analysis.comparison.changes.filter((row) => row.kind === 'Added').length,
        removed: analysis.comparison.changes.filter((row) => row.kind === 'Removed').length,
        modified: analysis.comparison.changes.filter((row) => row.kind === 'Modified').length,
        unchangedValues: analysis.comparison.records.filter(
          (row) => row.kind === 'Unchanged' && !row.elementSummary,
        ).length,
      },
      changedLocations: analysis.comparison.changes.map(({ before, after, kind }) => ({
        before,
        after,
        kind,
      })),
      reorderedArrays: analysis.comparison.reorderedArrays,
      comparisonBasis: request.evolution
        ? 'Original locations resolve in the exact adopted base revision linked by originalRequest. Change indexes are zero-based in changedLocations.'
        : 'Locations resolve against originalRequest.intentPackage and originalResponse. Change indexes are zero-based in changedLocations.',
    },
    validationFindings: analysis.findings,
    decisionReviews: analysis.reviewed.map(({ decision, changes }) => ({
      decisionId: decision.id,
      revision: decision.revision,
      changeIndexes: changes,
      ...(decisionAssessments[decision.id] ?? initialAssessment),
    })),
    traceabilityReview: {
      traces: analysis.traceChanges.map((changeIndexes, traceIndex) => ({
        traceIndex,
        changeIndexes,
      })),
      untracedChangeIndexes: analysis.uncovered,
    },
    unresolvedIssues: {
      questionIds: response.questions.map((question) => question.questionId),
      originalEvidenceRequestTracking: request.intent.context.evidenceRequests.map(
        ({ index, status, note }) => ({ index, status, note }),
      ),
      reviewNotes: Object.fromEntries(
        Object.entries(issueNotes).sort(([a], [b]) => a.localeCompare(b)),
      ),
      context:
        'Original request and response preserve the complete unresolved questions, conflicts and additional evidence requests.',
    },
    functionalVerification: analysis.scenarios.map(
      ({ node: _node, invalidGovernor: _invalid, ...item }) => ({
        ...item,
        ...(verificationAssessments[item.reviewKey] ?? initialAssessment),
        executionEstablished: false,
      }),
    ),
    candidateAcceptance: {
      status: 'accepted-for-further-development',
      modelApprovalEstablished: false,
      productionReadinessEstablished: false,
      implementationReadinessEstablished: false,
    },
    knownLimitations: reviewLimitations,
  };
}

export async function reconciliationReviewExport(
  request: ReviewReconciliationRequest,
  response: ReviewReconciliationResponse,
  analysis: ReconciliationAnalysis,
  decisionAssessments: Readonly<Record<string, Assessment>>,
  verificationAssessments: Readonly<Record<string, Assessment>>,
  issueNotes: Readonly<Record<string, string>>,
): Promise<ReviewExport> {
  const manifest = reconciliationReviewManifest(
    request,
    response,
    analysis,
    decisionAssessments,
    verificationAssessments,
    issueNotes,
  );
  const packageId = 'MRV-' + (await sha256(new TextEncoder().encode(JSON.stringify(manifest))));
  const text =
    JSON.stringify({ packageId, ...manifest }, null, 2).slice(0, -2) +
    `,\n  "originalRequest": ${request.artifact.text.trim()},\n  "originalResponse": ${response.artifact.text.trim()}\n}\n`;
  const base = request.intent.context.request.evidence.featureScope.identifier
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .slice(0, 80)
    .replace(/^[.-]+|[.-]+$/g, '');
  const safe =
    !base || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(base)
      ? 'candidate-' + base
      : base;
  return Object.freeze({
    packageId,
    review: {
      filename: safe + '.model-reconciliation-review.v0.1.json',
      blob: new Blob([text], { type: 'application/json' }),
    },
    candidate: {
      filename: safe + '.reconciled-candidate-model.json',
      blob: new Blob([response.candidate.model.text], { type: 'application/json' }),
    },
  });
}
