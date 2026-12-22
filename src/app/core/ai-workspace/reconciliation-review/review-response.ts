import {
  checksum,
  isObject,
  nonblank,
  positive,
  readJsonArtifact,
  strings,
  type JsonArtifact,
} from '../artifact-json';
import {
  inspectCandidate,
  type CandidateInspection,
} from '../candidate-review/candidate-inspection';
import type { EvidenceReference } from '../candidate-review/embedded-evidence';
import { reconciliationResponseContract } from '../reconciliation/reconciliation-request';

export const resultOutcomes = [
  'applied',
  'partial',
  'unresolved',
  'unsupported',
  'no-model-change',
] as const;

export interface DecisionReference {
  readonly decisionId: string;
  readonly revision: number;
}
export interface DecisionResult extends DecisionReference {
  readonly outcome: (typeof resultOutcomes)[number];
  readonly affectedModelLocations: readonly string[];
  readonly reason: string;
}

export interface ChangeTrace {
  readonly changeSummary: string;
  readonly originalModelLocations: readonly string[];
  readonly affectedModelLocations: readonly string[];
  readonly governingDecisions: readonly DecisionReference[];
  readonly evidenceReferences: readonly EvidenceReference[];
  readonly idChanges: readonly {
    readonly oldId: string;
    readonly newId: string;
    readonly rationale: string;
  }[];
}

export interface ResponseQuestion {
  readonly questionId: string;
  readonly originalText: string;
  readonly status: string;
  readonly note: string;
  readonly reason: string;
}

export interface ResponseConflict {
  readonly description: string;
  readonly decisionIds: readonly string[];
  readonly modelLocations: readonly string[];
}

export interface ResponseEvidenceRequest {
  readonly missingInformation: string;
  readonly reason: string;
  readonly originalRequestIndex?: number;
  readonly decisionIds?: readonly string[];
  readonly questionIds?: readonly string[];
}

export interface ReviewReconciliationResponse {
  readonly artifact: JsonArtifact;
  readonly requestId: string;
  readonly candidate: CandidateInspection;
  readonly results: readonly DecisionResult[];
  readonly traces: readonly ChangeTrace[];
  readonly questions: readonly ResponseQuestion[];
  readonly conflicts: readonly ResponseConflict[];
  readonly evidenceRequests: readonly ResponseEvidenceRequest[];
  readonly limitations: readonly string[];
}

export function decisionReference(item: unknown): item is DecisionReference {
  return isObject(item) && nonblank(item['decisionId']) && positive(item['revision']);
}

function records<T>(
  raw: unknown,
  key: string,
  validate: (item: Record<string, unknown>) => boolean,
): readonly T[] {
  if (!Array.isArray(raw)) throw new Error(`${key} must be an array.`);
  for (const [index, item] of raw.entries())
    if (!isObject(item) || !validate(item)) throw new Error(`Invalid ${key} record ${index + 1}.`);
  return raw as T[];
}

function evidenceReference(item: unknown): boolean {
  return (
    isObject(item) &&
    nonblank(item['evidenceId']) &&
    checksum(item['baselineSha256']) &&
    positive(item['startLine']) &&
    positive(item['endLine']) &&
    item['endLine'] >= item['startLine']
  );
}

export async function importReviewReconciliationResponse(
  blob: Blob,
  filename: string,
): Promise<ReviewReconciliationResponse> {
  const artifact = await readJsonArtifact(blob, filename, 'Model Reconciliation Response');
  const data = artifact.data;
  if (
    data['responseType'] !== reconciliationResponseContract.responseType ||
    data['formatVersion'] !== reconciliationResponseContract.formatVersion
  )
    throw new Error('Choose a Model Reconciliation Response in the supported 0.1 format.');
  const requestId = data['requestId'];
  if (!nonblank(requestId)) throw new Error('Response requestId is required.');
  const candidate = inspectCandidate(artifact, 'reconciledCandidateModel');
  const results = records<DecisionResult>(
    data['decisionReconciliationResults'],
    'decisionReconciliationResults',
    (item) =>
      decisionReference(item) &&
      resultOutcomes.some((outcome) => outcome === item['outcome']) &&
      strings(item['affectedModelLocations']) &&
      nonblank(item['reason']),
  );
  const traces = records<ChangeTrace>(
    data['modelChangeTraceability'],
    'modelChangeTraceability',
    (item) =>
      nonblank(item['changeSummary']) &&
      strings(item['originalModelLocations']) &&
      strings(item['affectedModelLocations']) &&
      Array.isArray(item['governingDecisions']) &&
      item['governingDecisions'].length > 0 &&
      item['governingDecisions'].every(decisionReference) &&
      Array.isArray(item['evidenceReferences']) &&
      item['evidenceReferences'].every(evidenceReference) &&
      Array.isArray(item['idChanges']) &&
      item['idChanges'].every(
        (change) =>
          isObject(change) &&
          nonblank(change['oldId']) &&
          nonblank(change['newId']) &&
          nonblank(change['rationale']),
      ),
  );
  const questions = records<ResponseQuestion>(
    data['unresolvedQuestions'],
    'unresolvedQuestions',
    (item) =>
      nonblank(item['questionId']) &&
      typeof item['originalText'] === 'string' &&
      (item['status'] === 'Open' || item['status'] === 'Deferred') &&
      typeof item['note'] === 'string' &&
      nonblank(item['reason']),
  );
  const conflicts = records<ResponseConflict>(
    data['unresolvedConflicts'],
    'unresolvedConflicts',
    (item) =>
      nonblank(item['description']) &&
      strings(item['decisionIds']) &&
      strings(item['modelLocations']),
  );
  const evidenceRequests = records<ResponseEvidenceRequest>(
    data['additionalEvidenceRequests'],
    'additionalEvidenceRequests',
    (item) =>
      nonblank(item['missingInformation']) &&
      nonblank(item['reason']) &&
      (!Object.hasOwn(item, 'originalRequestIndex') ||
        (typeof item['originalRequestIndex'] === 'number' &&
          Number.isSafeInteger(item['originalRequestIndex']) &&
          item['originalRequestIndex'] >= 0)) &&
      (!Object.hasOwn(item, 'decisionIds') || strings(item['decisionIds'])) &&
      (!Object.hasOwn(item, 'questionIds') || strings(item['questionIds'])),
  );
  const limitations = data['knownLimitations'];
  if (!strings(limitations))
    throw new Error('Response knownLimitations must be an array of strings.');
  return Object.freeze({
    artifact,
    requestId,
    candidate,
    results,
    traces,
    questions,
    conflicts,
    evidenceRequests,
    limitations,
  });
}
