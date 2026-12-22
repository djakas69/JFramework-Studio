import type { ModelElement } from '../../../core/model/element-index';
import type { LoadedModel } from '../../../core/model/json-model';
import { inspectModel } from '../../../core/model/model-import';
import { buildSemanticIndex, type SemanticIndex } from '../../../core/model/semantic-index';
import { candidateOffset, type PreparedDocument } from './candidate-document';

export interface ValidationFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly path?: string;
  readonly offset?: number;
}
export interface CandidateValidation {
  readonly candidate: LoadedModel | null;
  readonly findings: readonly ValidationFinding[];
  readonly passed: boolean;
}

export function validateCandidate(
  model: LoadedModel,
  base: SemanticIndex,
  plan: PreparedDocument,
  actualText: string,
): CandidateValidation {
  const inspected = inspectModel(
    { ...model.file, size: new TextEncoder().encode(actualText).length },
    actualText,
  );
  if ('issues' in inspected) return { candidate: null, passed: false, findings: inspected.issues };
  const candidate = inspected.model;
  const findings: ValidationFinding[] = [];
  if (actualText !== plan.text) {
    return {
      candidate,
      passed: false,
      findings: [
        {
          severity: 'error',
          message:
            'Candidate differs from the prepared source changes. Untouched or protected content cannot be altered.',
        },
      ],
    };
  }
  const next = buildSemanticIndex(candidate);
  const mapped = (offset: number) => candidateOffset(offset, plan.patches);
  const priorByLocation = new Map<number, ModelElement>();
  for (const element of base.elements) {
    const location = mapped(element.identityOffset);
    if (location !== undefined) priorByLocation.set(location, element);
  }

  for (const diagnostic of next.diagnostics) {
    if (diagnostic.kind === 'historical-reuse') continue;
    const elements = diagnostic.elements;
    const previous = elements.map((element) => priorByLocation.get(element.identityOffset));
    const existing = elements.every(
      (element, index) =>
        previous[index]?.identifier === element.identifier &&
        previous[index]?.category === element.category &&
        previous[index]?.context === element.context &&
        (element.category !== 'Other element' || previous[index]?.section === element.section),
    );
    findings.push({
      severity: existing ? 'warning' : 'error',
      path: elements[0]?.identityPath,
      offset: elements[0]?.identityOffset,
      message: existing
        ? 'Existing identifier conflict.'
        : 'Identifier conflict introduced in the same scope.',
    });
  }

  const nextRefs = new Map(next.references.map((reference) => [reference.offset, reference]));
  const updates = new Set(
    plan.locations
      .filter((location) => location.kind === 'reference')
      .map((location) => location.offset),
  );
  for (const previous of base.references) {
    if (previous.kind !== 'semantic') continue;
    const location = mapped(previous.offset);
    if (location === undefined) continue;
    const current = nextRefs.get(location);
    const oldTarget = previous.target && mapped(previous.target.identityOffset);
    const nextTarget = current?.target?.identityOffset;
    const sameCandidates =
      current &&
      previous.candidates.length === current.candidates.length &&
      current.candidates.every((option) =>
        previous.candidates.some((old) => mapped(old.identityOffset) === option.identityOffset),
      );
    let message: string | undefined;
    if (
      updates.has(previous.offset) &&
      (current?.resolution !== 'resolved' || nextTarget !== oldTarget)
    ) {
      message =
        'Prepared reference update does not resolve uniquely to the original target occurrence.';
    } else if (
      current?.resolution === 'unresolved' &&
      (previous.resolution !== 'unresolved' ||
        previous.identifier !== current.identifier ||
        previous.note !== current.note)
    ) {
      message = 'Newly unresolved reference.';
    } else if (
      current?.resolution === 'ambiguous' &&
      (previous.resolution !== 'ambiguous' || !sameCandidates)
    ) {
      message =
        previous.resolution === 'ambiguous'
          ? 'Existing ambiguous reference would gain or lose matching occurrences.'
          : 'Newly ambiguous reference.';
    } else if (
      current?.resolution === 'resolved' &&
      (previous.resolution !== 'resolved' || nextTarget !== oldTarget)
    ) {
      message = 'Reference would bind to a different target occurrence.';
    } else if (
      previous.scope &&
      (!current?.scope ||
        current.scope.context !== previous.scope.context ||
        current.scope.category !== previous.scope.category ||
        current.scope.revision !== previous.scope.revision ||
        current.locator !== previous.locator)
    ) {
      message = 'Reference declaration would lose or change its supported scope.';
    }
    if (message) {
      findings.push({
        severity: 'error',
        message,
        path: previous.sourcePath,
        offset: previous.offset,
      });
    } else if (current && current.resolution !== 'resolved') {
      findings.push({
        severity: 'warning',
        message: `Existing ${current.resolution} reference.`,
        path: previous.sourcePath,
        offset: previous.offset,
      });
    }
  }

  for (const issue of candidate.issues) {
    findings.push({
      severity: 'warning',
      message:
        (model.issues.some((old) => old.message === issue.message) ? 'Existing: ' : 'Candidate: ') +
        issue.message,
    });
  }
  return { candidate, findings, passed: !findings.some((issue) => issue.severity === 'error') };
}
