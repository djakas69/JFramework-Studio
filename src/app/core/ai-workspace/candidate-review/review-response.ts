import { isObject, nonblank, readJsonArtifact, strings, type JsonArtifact } from '../artifact-json';
import {
  modelGenerationProfile,
  modelGenerationResponseContract,
} from '../model-generation-profile';
import { inspectCandidate, type CandidateInspection } from './candidate-inspection';

export interface ReviewFinding {
  readonly severity: 'error' | 'warning' | 'manual';
  readonly message: string;
}

export interface EvidenceRequest {
  readonly index: number;
  readonly missingInformation: string;
  readonly reason: string;
}

export interface ReviewResponse {
  readonly artifact: JsonArtifact;
  readonly requestId: string | null;
  readonly candidate: CandidateInspection | null;
  readonly status: string | null;
  readonly traceRecords: readonly unknown[];
  readonly interpretationsAndUncertainties: readonly string[];
  readonly openQuestions: readonly string[];
  readonly additionalEvidenceRequests: readonly EvidenceRequest[];
  readonly knownLimitations: readonly string[];
  readonly findings: readonly ReviewFinding[];
}

const knownSections = new Set([
  ...Object.keys(modelGenerationProfile.requiredSections),
  ...Object.keys(modelGenerationProfile.optionalSections),
]);

export async function importReviewResponse(blob: Blob, filename: string): Promise<ReviewResponse> {
  const artifact = await readJsonArtifact(blob, filename, 'generation response');
  const data = artifact.data;
  if (data['responseType'] !== modelGenerationResponseContract.responseType)
    throw new Error('Choose a JFramework Model Generation Response.');
  if (data['formatVersion'] !== modelGenerationResponseContract.formatVersion)
    throw new Error('Unsupported response format version. Studio supports version 0.1.');

  const findings: ReviewFinding[] = [];
  const error = (message: string) => findings.push({ severity: 'error', message });
  const list = (field: string): readonly string[] => {
    const value = data[field];
    if (strings(value)) return value;
    error(`Response field ${field} must be an array of strings.`);
    return Array.isArray(value)
      ? Object.freeze(value.filter((item) => typeof item === 'string'))
      : [];
  };

  const requestId = nonblank(data['requestId']) ? data['requestId'] : null;
  if (!requestId) error('Response requestId must be a non-empty string.');
  const model = data['candidateModel'];
  let candidate: CandidateInspection | null = null;
  let status: string | null = null;
  if (isObject(model)) {
    try {
      candidate = inspectCandidate(artifact);
    } catch (issue) {
      error(issue instanceof Error ? issue.message : 'Candidate inspection failed.');
    }

    for (const section of Object.keys(modelGenerationProfile.requiredSections)) {
      if (!isObject(model[section])) error(`Candidate section ${section} must be a JSON object.`);
    }
    const metadata = model['metadata'];
    if (isObject(metadata)) {
      status = typeof metadata['status'] === 'string' ? metadata['status'] : null;
      if (status !== 'candidate') error('Candidate metadata.status must be candidate.');
      const baseline = metadata['baseline'];
      if (
        !isObject(baseline) ||
        !nonblank(baseline['id']) ||
        !nonblank(baseline['filename']) ||
        !nonblank(baseline['sha256']) ||
        !/^[a-f0-9]{64}$/.test(baseline['sha256'])
      )
        error('Candidate metadata.baseline must declare an ID, filename and SHA-256.');
    }

    for (const [label, section] of [
      ['metadata', metadata],
      ['implementationReadiness', model['implementationReadiness']],
    ] as const) {
      if (!isObject(section)) continue;
      for (const field of [
        'approvalEstablished',
        'readinessEstablished',
        'approved',
        'implementationReady',
      ]) {
        if (field in section && section[field] !== false)
          error(`Candidate ${label}.${field} must be false when supplied.`);
      }
    }
    const readiness = model['implementationReadiness'];
    if (
      isObject(readiness) &&
      typeof readiness['status'] === 'string' &&
      /^(approved|ready|implementationready|readyforimplementation|approvedforimplementation)$/.test(
        readiness['status'].toLowerCase().replace(/[^a-z]/g, ''),
      )
    )
      error('Candidate implementationReadiness claims approval or implementation readiness.');

    const unrecognized = Object.keys(model).filter((key) => !knownSections.has(key));
    if (unrecognized.length)
      findings.push({
        severity: 'warning',
        message: `Sections outside the generation profile are preserved for review: ${unrecognized.join(', ')}.`,
      });
  } else {
    error('Candidate Model must be a JSON object.');
  }

  const traceRecords = data['evidenceTraceability'];
  if (!Array.isArray(traceRecords)) error('Response field evidenceTraceability must be an array.');
  const additional = data['additionalEvidenceRequests'];
  const additionalEvidenceRequests: EvidenceRequest[] = [];
  if (Array.isArray(additional)) {
    for (const [index, item] of additional.entries()) {
      if (!isObject(item) || !nonblank(item['missingInformation']) || !nonblank(item['reason'])) {
        error(
          `Additional evidence request ${index + 1} needs missingInformation and reason strings.`,
        );
      } else {
        additionalEvidenceRequests.push(
          Object.freeze({
            index,
            missingInformation: item['missingInformation'],
            reason: item['reason'],
          }),
        );
      }
    }
  } else {
    error('Response field additionalEvidenceRequests must be an array.');
  }
  const knownEnvelopeFields = modelGenerationResponseContract.fields;
  const extensions = Object.keys(data).filter((key) => !Object.hasOwn(knownEnvelopeFields, key));
  if (extensions.length)
    findings.push({
      severity: 'warning',
      message: `Unrecognized response fields are preserved: ${extensions.join(', ')}.`,
    });

  return Object.freeze({
    artifact,
    requestId,
    candidate,
    status,
    traceRecords: Array.isArray(traceRecords) ? traceRecords : [],
    interpretationsAndUncertainties: list('interpretationsAndUncertainties'),
    openQuestions: list('openQuestions'),
    knownLimitations: list('knownLimitations'),
    additionalEvidenceRequests: Object.freeze(additionalEvidenceRequests),
    findings: Object.freeze(findings),
  });
}
