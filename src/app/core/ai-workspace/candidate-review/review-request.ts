import {
  checksum,
  isObject,
  nonblank,
  positive,
  readJsonArtifact,
  strings,
  type JsonArtifact,
} from '../artifact-json';
import { validateEvidencePackage, type ImportedEvidencePackage } from '../evidence-package-input';
import {
  generationPrinciples,
  generationRequestId,
  generationTask,
  instructionTemplateVersion,
  requestVersion,
} from '../model-generation-request';
import {
  modelGenerationProfile,
  modelGenerationResponseContract,
} from '../model-generation-profile';

export interface ReviewRequest {
  readonly artifact: JsonArtifact;
  readonly requestId: string;
  readonly evidence: ImportedEvidencePackage;
  readonly warnings: readonly string[];
}

function hasTextFields(value: unknown, fields: readonly string[]): boolean {
  return isObject(value) && fields.every((key) => nonblank(value[key]));
}

export async function importReviewRequest(blob: Blob, filename: string): Promise<ReviewRequest> {
  const artifact = await readJsonArtifact(blob, filename, 'generation request');
  const data = artifact.data;
  if (data['requestType'] !== 'jframework-model-generation-request')
    throw new Error('Choose a JFramework Model Generation Request.');
  if (data['formatVersion'] !== requestVersion)
    throw new Error('Unsupported request format version. Studio supports version 0.1.');
  const {
    requestId,
    configuration,
    sourceEvidencePackage,
    modelGenerationProfile: profile,
    responseContract,
    jframeworkPrinciples,
    instructions,
    taskObjective,
    limitations,
  } = data;
  if (
    data['taskType'] !== generationTask.type ||
    !isObject(configuration) ||
    configuration['taskType'] !== generationTask.type ||
    typeof configuration['additionalInstructions'] !== 'string'
  )
    throw new Error('The request task or generation configuration is invalid.');
  if (
    data['instructionTemplateVersion'] !== instructionTemplateVersion ||
    data['modelGenerationProfileVersion'] !== modelGenerationProfile.version ||
    !isObject(profile) ||
    profile['version'] !== modelGenerationProfile.version ||
    !isObject(responseContract) ||
    responseContract['responseType'] !== modelGenerationResponseContract.responseType ||
    responseContract['formatVersion'] !== modelGenerationResponseContract.formatVersion
  )
    throw new Error(
      'The request uses an unsupported instruction template, generation profile or response contract.',
    );
  if (
    !hasTextFields(
      profile['requiredSections'],
      Object.keys(modelGenerationProfile.requiredSections),
    ) ||
    !isObject(profile['optionalSections']) ||
    !strings(profile['conventions']) ||
    !nonblank(profile['basis']) ||
    !hasTextFields(
      responseContract['fields'],
      Object.keys(modelGenerationResponseContract.fields),
    ) ||
    !nonblank(responseContract['encoding'])
  )
    throw new Error('The request profile or response contract is incomplete.');
  if (
    !strings(jframeworkPrinciples) ||
    !generationPrinciples.every((principle) => jframeworkPrinciples.includes(principle)) ||
    !nonblank(instructions) ||
    !nonblank(taskObjective) ||
    !strings(limitations)
  )
    throw new Error(
      'The request is missing its principles, instructions, objective or limitations.',
    );

  const validated = validateEvidencePackage(data['evidencePackage']);
  if (
    !isObject(sourceEvidencePackage) ||
    !nonblank(sourceEvidencePackage['filename']) ||
    sourceEvidencePackage['formatVersion'] !== validated.data.formatVersion ||
    !positive(sourceEvidencePackage['byteSize']) ||
    !checksum(sourceEvidencePackage['originalBytesSha256']) ||
    !nonblank(sourceEvidencePackage['digestBasis'])
  )
    throw new Error('The request has an invalid source evidence package identity.');

  const expected = await generationRequestId(sourceEvidencePackage['originalBytesSha256'], {
    taskType: generationTask.type,
    additionalInstructions: configuration['additionalInstructions'],
  });
  if (requestId !== expected)
    throw new Error(
      'The request ID does not match the MVP 09 identity calculated from its package digest and configuration.',
    );

  return Object.freeze({
    artifact,
    requestId,
    evidence: validated.data,
    warnings: validated.warnings,
  });
}
