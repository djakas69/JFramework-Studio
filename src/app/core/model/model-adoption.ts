import type { AdoptionInput } from '../ai-workspace/adoption/adoption-input';
import type { JsonArtifact } from '../ai-workspace/artifact-json';
import type { ModelComparison } from '../ai-workspace/reconciliation-review/model-comparison';
import type { ReviewFinding } from '../ai-workspace/candidate-review/review-response';
import type { ReviewReconciliationRequest } from '../ai-workspace/reconciliation-review/review-request';
import { entries, textValue, type JsonNode, type LoadedModel } from './json-model';
import { sha256 } from '../sha256';

export interface AdoptionFeature {
  readonly identifier: string;
  readonly name: string;
  readonly baselineSha256: string;
}

export interface AdoptionBase {
  readonly model: LoadedModel | null;
  readonly revisionId: number | null;
  readonly epoch: number;
  readonly generation: number;
  readonly nextRevision: number;
  readonly reading: boolean;
}

export interface AdoptedIdentity {
  readonly revisionId: number;
  readonly filename: string;
  readonly originalBytesSha256: string;
  readonly byteSize: number;
}

export interface AdoptionProposal {
  readonly id: string;
  readonly input: AdoptionInput;
  readonly base: AdoptionBase;
  readonly previous: AdoptedIdentity | null;
  readonly comparison: ModelComparison | null;
}

export interface AdoptionAuthorization {
  readonly proposal: AdoptionProposal;
  readonly outstandingIssuesAcknowledged: boolean;
  readonly replacementAuthorized: boolean;
  readonly adoptionAuthorized: boolean;
}

export interface ModelAdoptionRecord {
  readonly id: string;
  readonly feature: AdoptionFeature;
  readonly safeFeature: string;
  readonly reviewPackageId: string;
  readonly review: JsonArtifact;
  readonly originalRequest: JsonArtifact;
  readonly originalResponse: JsonArtifact;
  readonly reconciliation: ReviewReconciliationRequest;
  readonly preparedEpoch: number;
  readonly previous: AdoptedIdentity | null;
  readonly resulting: AdoptedIdentity;
  readonly authorization: {
    readonly outstandingIssuesAcknowledged: true;
    readonly replacementAuthorized: boolean;
    readonly adoptionAuthorized: true;
  };
  readonly validationFindings: readonly ReviewFinding[];
  readonly timestamp: string;
}

export interface AdoptedProjectBase {
  readonly projectId: string;
  readonly revisionId: number;
  readonly model: LoadedModel;
  readonly adoption: ModelAdoptionRecord;
}

export async function adoptionIdentity(
  review: string,
  candidate: string,
  previous: string | null,
  epoch: number,
  revision: number,
): Promise<string> {
  const identity = ['0.1', review, candidate, previous, epoch, revision];
  return 'MAD-' + (await sha256(new TextEncoder().encode(JSON.stringify(identity))));
}

export function sameAdoptionBase(a: AdoptionBase, b: AdoptionBase): boolean {
  return (
    !a.reading &&
    !b.reading &&
    a.model === b.model &&
    a.epoch === b.epoch &&
    a.generation === b.generation &&
    a.revisionId === b.revisionId &&
    a.nextRevision === b.nextRevision
  );
}

function property(node: JsonNode | undefined, key: string): JsonNode | undefined {
  if (!node) return undefined;
  const matches = [...entries(node)].filter((entry) => entry.key === key);
  return matches.length === 1 ? matches[0]?.node : undefined;
}

export function replacementBlocker(active: LoadedModel | null, feature: AdoptionFeature): string {
  if (!active) return '';
  const metadata = property(active.root, 'metadata');
  const scope = property(active.root, 'featureScope');
  const baselineNode = property(metadata, 'baseline');
  const ambiguous = (
    [
      [active.root, 'metadata'],
      [active.root, 'featureScope'],
      [metadata, 'featureIdentifier'],
      [scope, 'identifier'],
      [metadata, 'feature'],
      [metadata, 'baseline'],
      [baselineNode, 'sha256'],
    ] as const
  ).some(
    ([node, key]) => node && [...entries(node)].filter((entry) => entry.key === key).length > 1,
  );
  if (ambiguous) return 'The active working model has ambiguous feature identity declarations.';
  const identifiers = [property(metadata, 'featureIdentifier'), property(scope, 'identifier')];
  const declared = identifiers.map(textValueOrMissing);
  if (identifiers.some(Boolean)) {
    if (identifiers.every((item, index) => !item || declared[index] === feature.identifier))
      return '';
  } else {
    const name = textValueOrMissing(property(metadata, 'feature'));
    const baseline = textValueOrMissing(property(baselineNode, 'sha256'));
    if (name === feature.name && baseline?.toLowerCase() === feature.baselineSha256) return '';
  }
  return 'The active working model belongs to an unrelated or unverified feature. Close it before starting a separate adoption.';
}

function textValueOrMissing(node: JsonNode | undefined) {
  return node && textValue(node);
}
