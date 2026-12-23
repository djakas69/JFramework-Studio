import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import type { AdoptedProjectBase } from '../../model/model-adoption';
import {
  checksum,
  isObject,
  positive,
  readJsonArtifact,
  type JsonArtifact,
} from '../artifact-json';
import { sameJson } from '../reconciliation/intent-decision-history';
import {
  evolutionRequestType,
  importEvolutionRequest,
  type EvolutionContext,
} from '../reconciliation/evolution-request';
import {
  importReconciliationInput,
  type ReconciliationInput,
} from '../reconciliation/reconciliation-input';
import {
  reconciliationManifest,
  reconciliationRequestId,
  reconciliationVersions,
} from '../reconciliation/reconciliation-request';

export interface ReviewReconciliationRequest {
  readonly artifact: JsonArtifact;
  readonly requestId: string;
  readonly intent: ReconciliationInput;
  readonly declaredIntentSha256: string;
  readonly evolution?: EvolutionContext;
}

export async function importReviewReconciliationRequest(
  blob: Blob,
  filename: string,
  base?: AdoptedProjectBase,
): Promise<ReviewReconciliationRequest> {
  const artifact = await readJsonArtifact(blob, filename, 'Model Reconciliation Request');
  const data = artifact.data;
  if (data['requestType'] === evolutionRequestType) return importEvolutionRequest(artifact, base);
  if (
    data['requestType'] !== 'jframework-model-reconciliation-request' ||
    data['formatVersion'] !== reconciliationVersions.request
  )
    throw new Error('Choose a Model Reconciliation Request in the supported 0.1 format.');
  const source = data['sourceIntentPackage'];
  const configuration = data['configuration'];
  if (
    !isObject(source) ||
    !checksum(source['originalBytesSha256']) ||
    !positive(source['byteSize']) ||
    source['formatVersion'] !== '0.1' ||
    !isObject(configuration) ||
    typeof configuration['additionalInstructions'] !== 'string'
  )
    throw new Error('Request intent identity or configuration is invalid.');
  const root = parseTree(artifact.text);
  const embedded = root && findNodeAtLocation(root, ['intentPackage']);
  if (embedded?.type !== 'object')
    throw new Error('The request must embed its original Developer Intent Package.');
  const embeddedBlob = new Blob([
    artifact.text.slice(embedded.offset, embedded.offset + embedded.length),
  ]);
  if (embeddedBlob.size > source['byteSize'])
    throw new Error('The embedded intent object exceeds its declared original byte size.');
  const intent = await importReconciliationInput(
    embeddedBlob,
    'embedded.developer-intent.v0.1.json',
  );
  const config = { additionalInstructions: configuration['additionalInstructions'] };
  const declaredIntentSha256 = source['originalBytesSha256'];
  const requestId = await reconciliationRequestId(declaredIntentSha256, config);
  if (data['requestId'] !== requestId)
    throw new Error(
      'The request ID does not match the MVP 12 identity calculated from the declared intent digest and configuration.',
    );
  const expected = reconciliationManifest(intent, config, requestId, {
    sha256: declaredIntentSha256,
    byteSize: source['byteSize'],
  });
  const checked = [
    'taskType',
    'taskObjective',
    'instructionTemplateVersion',
    'sourceIntentPackage',
    'feature',
    'candidateContext',
    'operativeIntent',
    'nonOperativeDecisionContext',
    'configuration',
    'jframeworkPrinciples',
    'instructions',
    'responseContract',
    'limitations',
  ] as const;
  for (const key of checked)
    if (!sameJson(data[key], expected[key]))
      throw new Error(`Request field ${key} disagrees with the verified intent context or format.`);
  const issues = data['unresolvedIssues'];
  if (
    !isObject(issues) ||
    !sameJson(
      { ...issues, reviewFindings: expected.unresolvedIssues.reviewFindings },
      expected.unresolvedIssues,
    ) ||
    !Array.isArray(issues['reviewFindings']) ||
    !issues['reviewFindings'].every(
      (item) =>
        isObject(item) &&
        (item['severity'] === 'manual' || item['severity'] === 'warning') &&
        typeof item['message'] === 'string',
    )
  )
    throw new Error('Request unresolved references or review findings are invalid.');
  return Object.freeze({ artifact, requestId, intent, declaredIntentSha256 });
}
