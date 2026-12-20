import type { JsonArtifact } from '../artifact-json';
import type { ReviewRequest } from './review-request';
import type { ReviewFinding, ReviewResponse } from './review-response';
import type { ReviewedTrace } from './traceability-review';

export const traceStatuses = [
  'Not reviewed',
  'Supported',
  'Questionable',
  'Not supported',
] as const;
export type TraceStatus = (typeof traceStatuses)[number];
export const evidenceRequestStatuses = ['Open', 'Deferred', 'Rejected', 'Resolved'] as const;
export type EvidenceRequestStatus = (typeof evidenceRequestStatuses)[number];

export interface ReviewDecision<Status extends string> {
  readonly status: Status;
  readonly note: string;
}

export const initialTraceReview: ReviewDecision<TraceStatus> = Object.freeze({
  status: 'Not reviewed',
  note: '',
});
export const initialEvidenceTracking: ReviewDecision<EvidenceRequestStatus> = Object.freeze({
  status: 'Open',
  note: '',
});

export const reviewLimitations = [
  'Candidate acceptance is for further developer review only. Model approval and implementation readiness are unestablished.',
  'Valid evidence locations do not establish semantic support, complete factual coverage or functional correctness.',
  'Manual reviews and request tracking record developer assessments in this session. They do not change the candidate or establish new facts.',
] as const;

export interface ReviewDownload {
  readonly filename: string;
  readonly blob: Blob;
}

function artifactIdentity(artifact: JsonArtifact) {
  const { filename, byteSize, sha256 } = artifact;
  return { filename, byteSize, originalBytesSha256: sha256 };
}

export function serializeCandidateReview(
  request: ReviewRequest,
  response: ReviewResponse,
  findings: readonly ReviewFinding[],
  traces: readonly ReviewedTrace[],
  sourceVerification: string,
  traceDecisions: Readonly<Record<number, ReviewDecision<TraceStatus>>>,
  evidenceTracking: Readonly<Record<number, ReviewDecision<EvidenceRequestStatus>>>,
): { readonly candidate: ReviewDownload; readonly review: ReviewDownload } {
  const manifest = {
    packageType: 'jframework-candidate-review',
    formatVersion: '0.1',
    requestIdentity: { ...artifactIdentity(request.artifact), requestId: request.requestId },
    responseIdentity: { ...artifactIdentity(response.artifact), requestId: response.requestId },
    validationSummary: {
      findings,
      responseContract: 'valid',
      traceRecords: traces.length,
      validLocators: traces.filter((trace) => trace.status === 'valid').length,
      sourceVerification,
    },
    traceReviews: traces.map(({ index }) => ({
      evidenceTraceabilityIndex: index,
      ...(traceDecisions[index] ?? initialTraceReview),
    })),
    additionalEvidenceRequestReviews: response.additionalEvidenceRequests.map(({ index }) => ({
      additionalEvidenceRequestIndex: index,
      ...(evidenceTracking[index] ?? initialEvidenceTracking),
    })),
    candidateAcceptance: {
      status: 'accepted-for-further-review',
      modelApprovalEstablished: false,
      implementationReadinessEstablished: false,
    },
    knownLimitations: [...reviewLimitations, ...response.knownLimitations],
  };
  // Insert the original JSON tokens so unknown fields and numeric token spelling
  // survive independently of the parsed review representation.
  const json =
    JSON.stringify(manifest, null, 2).slice(0, -2) +
    `,\n  "originalRequest": ${request.artifact.text.trim()},\n  "originalResponse": ${response.artifact.text.trim()}\n}\n`;
  const base = request.evidence.featureScope.identifier
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .slice(0, 80)
    .replace(/^[.-]+|[.-]+$/g, '');
  const name =
    !base || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(base)
      ? 'candidate-' + base
      : base;
  return {
    candidate: {
      filename: `${name}.candidate-model.json`,
      blob: new Blob([response.candidate!.model.text], { type: 'application/json' }),
    },
    review: {
      filename: `${name}.candidate-review.v0.1.json`,
      blob: new Blob([json], { type: 'application/json' }),
    },
  };
}
