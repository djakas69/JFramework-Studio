import {
  adoptionIdentity,
  type AdoptionBase,
  type AdoptionProposal,
} from '../../model/model-adoption';
import { sha256 } from '../../sha256';
import { compareModelStructure } from '../reconciliation-review/model-comparison';
import type { AdoptionInput } from './adoption-input';

export async function prepareAdoptionProposal(
  input: AdoptionInput,
  base: AdoptionBase,
): Promise<AdoptionProposal> {
  const bytes = base.model ? new TextEncoder().encode(base.model.text) : null;
  const previous =
    base.model && base.revisionId !== null && bytes
      ? Object.freeze({
          revisionId: base.revisionId,
          filename: base.model.file.name,
          byteSize: bytes.byteLength,
          originalBytesSha256: await sha256(bytes),
        })
      : null;
  const id = await adoptionIdentity(
    input.artifact.sha256,
    input.candidateSha256,
    previous?.originalBytesSha256 ?? null,
    base.epoch,
    base.nextRevision,
  );
  const comparison = base.model ? compareModelStructure(base.model, input.candidate) : null;
  return Object.freeze({ id, input, base, previous, comparison });
}
