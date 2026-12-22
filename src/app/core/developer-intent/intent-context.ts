import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import {
  checksum,
  isObject,
  nonblank,
  positive,
  readJsonArtifact,
  strings,
  type JsonArtifact,
} from '../ai-workspace/artifact-json';
import {
  evidenceRequestStatuses,
  traceStatuses,
  type EvidenceRequestStatus,
  type TraceStatus,
} from '../ai-workspace/candidate-review/candidate-review-export';
import type { CandidateInspection } from '../ai-workspace/candidate-review/candidate-inspection';
import { compareFeatureScope } from '../ai-workspace/candidate-review/feature-scope-review';
import {
  importReviewRequest,
  type ReviewRequest,
} from '../ai-workspace/candidate-review/review-request';
import {
  importReviewResponse,
  type ReviewFinding,
  type ReviewResponse,
} from '../ai-workspace/candidate-review/review-response';
import {
  reviewTraceability,
  type ReviewedTrace,
} from '../ai-workspace/candidate-review/traceability-review';
import { evidenceResolver } from '../ai-workspace/candidate-review/embedded-evidence';
import { sha256 } from '../sha256';

interface DeclaredIdentity {
  readonly filename: string;
  readonly byteSize: number;
  readonly originalBytesSha256: string;
  readonly requestId: string;
}

export interface IntentQuestion {
  readonly id: string;
  readonly index: number;
  readonly text: string;
}

export interface IntentContext {
  readonly artifact: JsonArtifact;
  readonly requestIdentity: DeclaredIdentity;
  readonly responseIdentity: DeclaredIdentity;
  readonly request: ReviewRequest;
  readonly response: ReviewResponse;
  readonly candidate: CandidateInspection;
  readonly candidateSha256: string;
  readonly traces: readonly ReviewedTrace[];
  readonly questions: readonly IntentQuestion[];
  readonly evidenceRequests: readonly {
    readonly index: number;
    readonly missingInformation: string;
    readonly reason: string;
    readonly status: EvidenceRequestStatus;
    readonly note: string;
  }[];
  readonly knownLimitations: readonly string[];
  readonly findings: readonly ReviewFinding[];
  readonly priorFindings: readonly ReviewFinding[];
  readonly resolveEvidence: ReturnType<typeof evidenceResolver>;
}

function identity(value: unknown, label: string): DeclaredIdentity {
  if (
    !isObject(value) ||
    !nonblank(value['filename']) ||
    !positive(value['byteSize']) ||
    !checksum(value['originalBytesSha256']) ||
    !nonblank(value['requestId'])
  )
    throw new Error(`The declared ${label} identity is invalid.`);
  return {
    filename: value['filename'],
    byteSize: value['byteSize'],
    originalBytesSha256: value['originalBytesSha256'],
    requestId: value['requestId'],
  };
}

function readTracking<Status extends string>(
  raw: unknown,
  key: string,
  count: number,
  allowed: readonly Status[],
) {
  if (!Array.isArray(raw) || raw.length !== count)
    throw new Error(`Review must contain one ${key} entry per original record.`);
  const result = Array<{ readonly status: Status; readonly note: string }>(count);
  for (const item of raw) {
    const index = isObject(item) ? item[key] : undefined;
    const status = isObject(item) ? allowed.find((value) => value === item['status']) : undefined;
    if (
      !isObject(item) ||
      typeof index !== 'number' ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index >= count ||
      result[index] ||
      !status ||
      typeof item['note'] !== 'string'
    )
      throw new Error(`Invalid or duplicated ${key} review record.`);
    result[index] = Object.freeze({ status, note: item['note'] });
  }
  return result;
}

export async function importIntentContext(blob: Blob, filename: string): Promise<IntentContext> {
  const artifact = await readJsonArtifact(blob, filename, 'Candidate Review Package');
  const data = artifact.data;
  if (data['packageType'] !== 'jframework-candidate-review')
    throw new Error('Choose a JFramework Candidate Review Package.');
  if (data['formatVersion'] !== '0.1')
    throw new Error('Unsupported Candidate Review Package version. Studio supports version 0.1.');
  const requestIdentity = identity(data['requestIdentity'], 'request');
  const responseIdentity = identity(data['responseIdentity'], 'response');
  const acceptance = data['candidateAcceptance'];
  if (
    !isObject(acceptance) ||
    acceptance['status'] !== 'accepted-for-further-review' ||
    acceptance['modelApprovalEstablished'] !== false ||
    acceptance['implementationReadinessEstablished'] !== false
  )
    throw new Error(
      'The review must record acceptance for further review, with model approval and readiness unset.',
    );
  const limitations = data['knownLimitations'];
  if (!strings(limitations))
    throw new Error('Review knownLimitations must be an array of strings.');

  const root = parseTree(artifact.text);
  const original = (key: string) => {
    const node = root && findNodeAtLocation(root, [key]);
    if (node?.type !== 'object')
      throw new Error(`The review is missing its embedded ${key} object.`);
    return new Blob([artifact.text.slice(node.offset, node.offset + node.length)]);
  };
  const [request, response] = await Promise.all([
    importReviewRequest(original('originalRequest'), requestIdentity.filename),
    importReviewResponse(original('originalResponse'), responseIdentity.filename),
  ]);
  if (
    request.requestId !== response.requestId ||
    request.requestId !== requestIdentity.requestId ||
    request.requestId !== responseIdentity.requestId
  )
    throw new Error(
      'The embedded request, response and declared review identities do not associate.',
    );
  const review = reviewTraceability(response, request.evidence);
  const findings = [
    ...response.findings,
    ...review.findings,
    ...compareFeatureScope(request, response),
  ];
  const errors = findings.filter((item) => item.severity === 'error');
  if (errors.length || !response.candidate)
    throw new Error(
      'Embedded candidate integrity failed. ' + errors.map((item) => item.message).join(' '),
    );

  const summary = data['validationSummary'];
  if (
    !isObject(summary) ||
    summary['responseContract'] !== 'valid' ||
    summary['traceRecords'] !== review.traces.length ||
    summary['validLocators'] !== review.traces.filter((item) => item.status === 'valid').length ||
    !['unavailable', 'different-report', 'verified'].some(
      (state) => state === summary['sourceVerification'],
    ) ||
    !Array.isArray(summary['findings']) ||
    !summary['findings'].every(
      (item) =>
        isObject(item) &&
        (item['severity'] === 'warning' || item['severity'] === 'manual') &&
        nonblank(item['message']),
    )
  )
    throw new Error(
      'The imported review validation summary is invalid or disagrees with the verified embedded structure.',
    );
  readTracking<TraceStatus>(
    data['traceReviews'],
    'evidenceTraceabilityIndex',
    review.traces.length,
    traceStatuses,
  );
  const evidenceTracking = readTracking(
    data['additionalEvidenceRequestReviews'],
    'additionalEvidenceRequestIndex',
    response.additionalEvidenceRequests.length,
    evidenceRequestStatuses,
  );
  const candidate = response.candidate;
  return Object.freeze({
    artifact,
    requestIdentity: Object.freeze(requestIdentity),
    responseIdentity: Object.freeze(responseIdentity),
    request,
    response,
    candidate,
    candidateSha256: await sha256(new TextEncoder().encode(candidate.model.text)),
    traces: review.traces,
    questions: Object.freeze(
      response.openQuestions.map((text, index) =>
        Object.freeze({
          id: 'Q-' + String(index + 1).padStart(3, '0'),
          text,
          index,
        }),
      ),
    ),
    evidenceRequests: Object.freeze(
      response.additionalEvidenceRequests.map((item) =>
        Object.freeze({ ...item, ...evidenceTracking[item.index]! }),
      ),
    ),
    knownLimitations: limitations,
    priorFindings: summary['findings'] as readonly ReviewFinding[],
    findings: Object.freeze([
      ...findings,
      ...request.warnings.map((message): ReviewFinding => ({ severity: 'warning', message })),
    ]),
    resolveEvidence: evidenceResolver(request.evidence),
  });
}
