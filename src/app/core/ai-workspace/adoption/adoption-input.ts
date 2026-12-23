import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { sha256 } from '../../sha256';
import type { AdoptedProjectBase } from '../../model/model-adoption';
import { deterministicEvolutionText } from '../reconciliation/deterministic-evolution';
import {
  checksum,
  isObject,
  nonblank,
  positive,
  readJsonArtifact,
  type JsonArtifact,
} from '../artifact-json';
import { sameJson } from '../reconciliation/intent-decision-history';
import { analyzeReconciliation } from '../reconciliation-review/review-analysis';
import {
  assessmentStatuses,
  reconciliationReviewManifest,
  type Assessment,
} from '../reconciliation-review/review-export';
import { importReviewReconciliationRequest } from '../reconciliation-review/review-request';
import { importReviewReconciliationResponse } from '../reconciliation-review/review-response';

export interface OriginalReviewArtifacts {
  readonly request: JsonArtifact;
  readonly response: JsonArtifact;
}

export type AdoptionInput = Awaited<ReturnType<typeof importAdoptionReview>>;

async function recoverOriginal(
  nested: string,
  declared: unknown,
  role: 'request' | 'response',
  exact?: JsonArtifact,
): Promise<{ blob: Blob; filename: string }> {
  if (
    !isObject(declared) ||
    !nonblank(declared['filename']) ||
    !checksum(declared['originalBytesSha256']) ||
    !positive(declared['byteSize'])
  )
    throw new Error(`The reconciliation ${role} identity is invalid.`);
  const filename = declared['filename'];
  const size = declared['byteSize'];
  const digest = declared['originalBytesSha256'];
  if (exact) {
    if (
      exact.filename !== filename ||
      exact.byteSize !== size ||
      exact.sha256 !== digest ||
      exact.text.trim() !== nested
    )
      throw new Error(`The approved session review does not match its original ${role} bytes.`);
    return { blob: exact.blob, filename };
  }
  // The review embeds the object without its outer framing. Verify supported
  // framing against the declared size and SHA-256 without changing object bytes.
  const encoder = new TextEncoder();
  for (const prefix of ['', '\uFEFF']) {
    for (const suffix of ['', '\n', '\r\n']) {
      const bytes = encoder.encode(prefix + nested + suffix);
      if (bytes.byteLength === size && (await sha256(bytes)) === digest)
        return { blob: new Blob([bytes]), filename };
    }
  }
  throw new Error(
    `The embedded reconciliation ${role} does not verify against its declared original bytes. Check line endings or use its approved session review.`,
  );
}

function assessments(
  rows: unknown,
  key: 'decisionId' | 'reviewKey',
): Readonly<Record<string, Assessment>> {
  if (!Array.isArray(rows)) throw new Error(`Review assessments for ${key} must be an array.`);
  const entries = new Map<string, Assessment>();
  for (const item of rows) {
    const id = isObject(item) ? item[key] : undefined;
    if (!nonblank(id) || entries.has(id) || !isObject(item) || typeof item['note'] !== 'string')
      throw new Error(`Invalid or duplicated review assessment for ${key}.`);
    const status = assessmentStatuses.find((value) => value === item['status']);
    if (!status) throw new Error(`Unsupported review assessment for ${id}.`);
    entries.set(id, Object.freeze({ status, note: item['note'] }));
  }
  return Object.freeze(Object.fromEntries(entries));
}

export async function importAdoptionReview(
  blob: Blob,
  filename: string,
  exact?: OriginalReviewArtifacts,
  evolutionBase?: AdoptedProjectBase,
) {
  const artifact = await readJsonArtifact(blob, filename, 'Model Reconciliation Review Package');
  const { packageId, originalRequest, originalResponse, ...manifest } = artifact.data;
  if (
    manifest['packageType'] !== 'jframework-model-reconciliation-review' ||
    manifest['formatVersion'] !== '0.1'
  )
    throw new Error('Choose a Model Reconciliation Review Package in the supported 0.1 format.');
  const calculatedId = 'MRV-' + (await sha256(new TextEncoder().encode(JSON.stringify(manifest))));
  if (packageId !== calculatedId)
    throw new Error('Review package ID disagrees with its calculated manifest identity.');
  const expectedAcceptance = {
    status: 'accepted-for-further-development',
    modelApprovalEstablished: false,
    productionReadinessEstablished: false,
    implementationReadinessEstablished: false,
  };
  if (!sameJson(manifest['candidateAcceptance'], expectedAcceptance))
    throw new Error(
      'Candidate acceptance for further development is required, with model approval and readiness unset.',
    );

  const root = parseTree(artifact.text);
  const objectSlice = (field: string) => {
    const node = root && findNodeAtLocation(root, [field]);
    if (node?.type !== 'object') throw new Error(`Review missing its embedded ${field} object.`);
    return artifact.text.slice(node.offset, node.offset + node.length);
  };
  if (!isObject(originalRequest) || !isObject(originalResponse))
    throw new Error('Review must embed the original reconciliation request and response.');
  const [requestSource, responseSource] = await Promise.all([
    recoverOriginal(
      objectSlice('originalRequest'),
      manifest['requestIdentity'],
      'request',
      exact?.request,
    ),
    recoverOriginal(
      objectSlice('originalResponse'),
      manifest['responseIdentity'],
      'response',
      exact?.response,
    ),
  ]);
  const [request, response] = await Promise.all([
    importReviewReconciliationRequest(requestSource.blob, requestSource.filename, evolutionBase),
    importReviewReconciliationResponse(responseSource.blob, responseSource.filename),
  ]);
  if (manifest['requestId'] !== request.requestId || response.requestId !== request.requestId)
    throw new Error(
      'The review, reconciliation request and response do not share the same request ID.',
    );
  if (
    request.evolution &&
    (await sha256(new TextEncoder().encode(deterministicEvolutionText(request)))) !==
      response.artifact.sha256
  )
    throw new Error(
      'The evolution response differs from the deterministic result for the approved change.',
    );

  const analysis = analyzeReconciliation(request, response);
  const errors = analysis.findings.filter((item) => item.severity === 'error');
  if (errors.length || analysis.uncovered.length)
    throw new Error(
      'Independent reconciliation validation failed. ' +
        (errors.map((item) => item.message).join(' ') || 'Structural changes lack traceability.'),
    );

  const decisionAssessments = assessments(manifest['decisionReviews'], 'decisionId');
  const verificationAssessments = assessments(manifest['functionalVerification'], 'reviewKey');
  const issues = manifest['unresolvedIssues'];
  const notes = isObject(issues) ? issues['reviewNotes'] : undefined;
  if (!isObject(notes) || !Object.values(notes).every((item) => typeof item === 'string'))
    throw new Error('Unresolved issue review notes must be named text values.');
  if (request.evolution && !sameJson(notes, request.evolution.reviewNotes))
    throw new Error('The evolution review must preserve the previous unresolved issue notes.');
  const expected = reconciliationReviewManifest(
    request,
    response,
    analysis,
    decisionAssessments,
    verificationAssessments,
    notes as Readonly<Record<string, string>>,
  );
  const serializedExpected = JSON.parse(JSON.stringify(expected)) as Record<string, unknown>;
  for (const [key, value] of Object.entries(serializedExpected)) {
    if (!sameJson(manifest[key], value))
      throw new Error(
        `Review field ${key} disagrees with independently calculated reconciliation results.`,
      );
  }
  if (Object.keys(manifest).length !== Object.keys(serializedExpected).length)
    throw new Error('Review contains unsupported manifest fields.');
  const candidateBytes = new TextEncoder().encode(response.candidate.model.text);
  const candidateSha256 = await sha256(candidateBytes);
  const scope = request.intent.context.request.evidence.featureScope;
  const feature = Object.freeze({
    identifier: scope.identifier,
    name: scope.name,
    baselineSha256: request.intent.context.request.evidence.baselineArtifact.sha256,
  });
  const base = feature.identifier
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .slice(0, 80)
    .replace(/^[.-]+|[.-]+$/g, '');
  const safe =
    !base || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(base)
      ? 'candidate-' + base
      : base;
  const candidate = Object.freeze({
    ...response.candidate.model,
    file: Object.freeze({
      name: safe + '.reconciled-candidate-model.json',
      size: candidateBytes.byteLength,
      lastModified: 0,
    }),
  });
  const blockers = analysis.reviewed.flatMap(({ decision }) =>
    decisionAssessments[decision.id]?.status === 'Accepted'
      ? []
      : [`${decision.id} revision ${decision.revision} requires an Accepted developer assessment.`],
  );
  return Object.freeze({
    artifact,
    packageId,
    request,
    response,
    analysis,
    feature,
    safe,
    candidate,
    candidateSha256,
    decisionAssessments,
    verificationAssessments,
    issueNotes: notes as Readonly<Record<string, string>>,
    blockers: Object.freeze(blockers),
  });
}
