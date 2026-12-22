import type { ModelElement } from '../../../core/model/element-index';
import {
  resolveScopedReference,
  type ModelReference,
  type SemanticIndex,
} from '../../../core/model/semantic-index';
import type { ChangeProposal } from './change-proposal';

type ScopedResolution = ReturnType<typeof resolveScopedReference>;

export interface ReferenceImpact {
  readonly kind: 'reference';
  readonly reference: ModelReference;
  readonly before: ScopedResolution;
  readonly after: ScopedResolution;
  readonly rule: string;
  readonly explanation: string;
}

export interface IdentifierConflict {
  readonly kind: 'conflict';
  readonly element: ModelElement;
  readonly conflicts: readonly ModelElement[];
  readonly rule: string;
  readonly explanation: string;
}

export function analyzeIntegrity(index: SemanticIndex, proposal: ChangeProposal) {
  const findings: (ReferenceImpact | IdentifierConflict)[] = [];
  if (proposal.type !== 'rename' && proposal.type !== 'remove')
    return { findings, removedDeclarations: 0 };

  const selected = proposal.element;
  const start = selected.node.offset;
  const end = start + selected.node.length;
  const removed = (offset: number) => proposal.type === 'remove' && offset >= start && offset < end;
  const renamed =
    proposal.type === 'rename' ? { ...selected, identifier: proposal.proposedValue } : undefined;
  const identifiers = new Set([selected.identifier]);
  if (renamed) identifiers.add(renamed.identifier);
  for (const element of index.elements) {
    if (removed(element.identityOffset)) identifiers.add(element.identifier);
  }
  const buckets = new Map<string, ModelElement[]>();
  for (const element of index.elements) {
    if (!identifiers.has(element.identifier)) continue;
    const entries = buckets.get(element.identifier);
    if (entries) entries.push(element);
    else buckets.set(element.identifier, [element]);
  }

  if (renamed) {
    const conflicts = (buckets.get(renamed.identifier) ?? []).filter(
      (element) =>
        element.context === renamed.context &&
        element.category === renamed.category &&
        (element.category !== 'Other element' || element.section === renamed.section),
    );
    if (conflicts.length)
      findings.push({
        kind: 'conflict',
        element: renamed,
        conflicts,
        rule: 'Scoped identifier uniqueness',
        explanation: 'The proposed identifier already occurs in this category and context.',
      });
  }

  let removedDeclarations = 0;
  for (const reference of index.references) {
    const { identifier, scope } = reference;
    if (!scope || identifier === undefined) continue;
    if (removed(reference.offset)) {
      removedDeclarations++;
      continue;
    }
    if (reference.locator === 'pointer') continue;
    if (!identifiers.has(identifier)) continue;

    const original = buckets.get(identifier) ?? [];
    const next = original.filter(
      (element) =>
        !removed(element.identityOffset) &&
        (!renamed || element.identityOffset !== selected.identityOffset),
    );
    if (renamed?.identifier === identifier) next.push(renamed);
    const before = resolveScopedReference(original, scope);
    const after = resolveScopedReference(next, scope);
    if (
      before.candidates.length === after.candidates.length &&
      before.revisionMismatch === after.revisionMismatch &&
      before.candidates.every((element) =>
        after.candidates.some((candidate) => candidate.identityOffset === element.identityOffset),
      )
    )
      continue;

    const explanation = after.revisionMismatch
      ? 'Matching identities would remain, but none has the declared decision revision.'
      : after.resolution === 'unresolved'
        ? 'No matching identity remains in the reference’s scope.'
        : after.resolution === 'ambiguous'
          ? before.resolution === 'ambiguous'
            ? 'The set of matching identities would change and remain ambiguous.'
            : 'Multiple identities would match in the reference’s scope.'
          : before.resolution === 'unresolved'
            ? 'The existing reference text would now resolve to one identity.'
            : 'The reference would resolve to a different unique occurrence or gain a unique target.';
    findings.push({
      kind: 'reference',
      reference,
      before,
      after,
      rule:
        scope.revision === undefined
          ? 'Exact identifier in declared category and context'
          : 'Exact decision identifier and revision in declared context',
      explanation,
    });
  }
  return { findings, removedDeclarations };
}
