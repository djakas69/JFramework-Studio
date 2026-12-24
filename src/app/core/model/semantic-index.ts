import { declaredRevision, entries, textValue, type LoadedModel } from './json-model';
import {
  indexElements,
  type ElementContext,
  type IdentityDiagnostic,
  type ModelElement,
} from './element-index';
import {
  jsonPath,
  jsonPointer,
  locationSegments,
  schemaPath,
  walkModel,
  type JsonRow,
} from './model-location';
import { referenceRule, type ReferenceKind } from './reference-rules';

export type Resolution = 'resolved' | 'unresolved' | 'ambiguous' | 'external' | 'unsupported';

export interface ReferenceScope {
  readonly category: string | readonly string[];
  readonly context: ElementContext;
  readonly revision?: number;
}

export function resolveScopedReference(elements: readonly ModelElement[], scope: ReferenceScope) {
  const categories = typeof scope.category === 'string' ? [scope.category] : scope.category;
  const matches = elements.filter(
    (element) => categories.includes(element.category) && element.context === scope.context,
  );
  const candidates =
    scope.revision === undefined
      ? matches
      : matches.filter((element) => element.revision === scope.revision);
  const resolution =
    candidates.length === 1 ? 'resolved' : candidates.length ? 'ambiguous' : 'unresolved';
  return {
    candidates,
    resolution,
    target: resolution === 'resolved' ? candidates[0] : undefined,
    revisionMismatch: matches.length > 0 && candidates.length === 0,
  } as const;
}

export interface ModelReference {
  readonly offset: number;
  readonly sourcePath: string;
  readonly property: string;
  readonly identifier: string | undefined;
  readonly kind: ReferenceKind;
  readonly scope?: ReferenceScope;
  readonly locator?: 'pointer';
  readonly resolution: Resolution;
  readonly sources: readonly ModelElement[];
  readonly target: ModelElement | undefined;
  readonly candidates: readonly ModelElement[];
  readonly note: string | undefined;
}

export interface SemanticIndex {
  readonly elements: readonly ModelElement[];
  readonly diagnostics: readonly IdentityDiagnostic[];
  readonly references: readonly ModelReference[];
  readonly summary: {
    readonly elements: number;
    readonly recognized: number;
    readonly resolved: number;
    readonly unresolved: number;
    readonly ambiguous: number;
  };
  outgoing(element: ModelElement): readonly ModelReference[];
  incoming(element: ModelElement): readonly ModelReference[];
}

function isWebUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) && URL.canParse(value);
}

export function buildSemanticIndex(model: LoadedModel): SemanticIndex {
  const rows = Array.from(walkModel({ key: '$', node: model.root }));
  const { elements, byObject, byIdentifier, diagnostics } = indexElements(rows);
  const references: ModelReference[] = [];
  const outgoingByObject = new Map<number, ModelReference[]>();
  const incomingByIdentity = new Map<number, ModelReference[]>();
  const owners = new Map<JsonRow, number>();
  const arrayItems = new Map<JsonRow, JsonRow[]>();
  const rowsByOffset = new Map(rows.map((row) => [row.node.offset, row]));
  let elementsByPointer: Map<string, ModelElement[]> | undefined;

  for (const row of rows) {
    if (row.parent?.node.type === 'array') {
      const siblings = arrayItems.get(row.parent);
      if (siblings) siblings.push(row);
      else arrayItems.set(row.parent, [row]);
    }
    const owner = byObject.has(row.node.offset)
      ? row.node.offset
      : row.parent && owners.get(row.parent);
    if (owner !== null && owner !== undefined) owners.set(row, owner);
  }

  function pointerTargets(pointer: string): readonly ModelElement[] {
    if (!elementsByPointer) {
      elementsByPointer = new Map();
      for (const [row, owner] of owners) {
        const path = jsonPointer(row);
        const candidates = elementsByPointer.get(path) ?? [];
        for (const element of byObject.get(owner)!) {
          if (!candidates.includes(element)) candidates.push(element);
        }
        elementsByPointer.set(path, candidates);
      }
    }
    return elementsByPointer.get(pointer) ?? [];
  }

  for (const row of rows) {
    if (!row.parent || typeof row.key !== 'string' || row.parent.node.type !== 'object') continue;
    const segments = locationSegments(row);
    const legacy = segments[0] === 'legacyModel';
    const relative = legacy ? segments.slice(1) : segments;
    const rule = referenceRule(row.key, schemaPath(relative), relative);
    if (!rule) continue;

    const owner = owners.get(row.parent);
    const sources = owner === undefined ? [] : byObject.get(owner)!;
    const context: ElementContext =
      legacy || (sources.length > 0 && sources.every((element) => element.context === 'historical'))
        ? 'historical'
        : 'current';
    const shape = rule.kind === 'semantic' ? rule.semantic.shape : undefined;
    const allowsArray = !shape || shape === 'array';
    const values = row.node.type === 'array' && allowsArray ? (arrayItems.get(row) ?? []) : [row];
    const decisionIds =
      shape === 'governing-decision'
        ? [...entries(row.node)].filter(({ key }) => key === 'decisionId')
        : [];
    if (decisionIds.length === 1) values[0] = rowsByOffset.get(decisionIds[0]!.node.offset)!;

    for (const value of values) {
      const identifier = textValue(value.node);
      let resolution: Resolution = 'unsupported';
      let candidates: readonly ModelElement[] = [];
      let note: string | undefined;
      let scope: ReferenceScope | undefined;
      let locator: ModelReference['locator'];
      if (rule.kind === 'semantic') {
        const revision = shape === 'governing-decision' ? declaredRevision(row.node) : undefined;
        const pointer = rule.semantic.allowsPointer && identifier?.startsWith('/');
        const supported =
          identifier !== undefined &&
          (shape === 'governing-decision'
            ? decisionIds.length === 1 && revision !== undefined
            : shape !== 'array' || row.node.type === 'array');
        if (!supported) {
          note =
            shape === 'governing-decision'
              ? 'Expected one non-blank decisionId and one positive integer revision in governingDecision.'
              : shape === 'array'
                ? 'Expected an array of non-blank reference strings.'
                : 'Expected a non-blank identifier string.';
        } else if (pointer && /~(?:[^01]|$)/.test(identifier)) {
          note = 'JSON Pointer has an invalid escape.';
        } else {
          scope = { category: rule.semantic.category, context, revision };
          if (pointer) locator = 'pointer';
          const matches = pointer
            ? pointerTargets(
                legacy && !/^\/legacyModel(?:\/|$)/.test(identifier)
                  ? '/legacyModel' + identifier
                  : identifier,
              )
            : (byIdentifier.get(identifier) ?? []);
          const workflow = rule.semantic.workflowLocal ? row.parent.parent?.parent : undefined;
          const targets = workflow
            ? matches.filter((element) => element.path.startsWith(jsonPath(workflow) + '["nodes"]['))
            : matches;
          const binding = resolveScopedReference(targets, scope);
          ({ candidates, resolution } = binding);
          if (binding.revisionMismatch) {
            const available = targets
              .filter(
                (element) =>
                  element.category === 'Developer decision' && element.context === context,
              )
              .map((element) => element.revision ?? 'missing or malformed');
            note = `Decision revision mismatch. Expected revision ${revision}. Available revisions: ${[...new Set(available)].join(', ')}.`;
          } else if (resolution !== 'resolved') {
            const categories = [rule.semantic.category].flat().join(', ');
            note = `Target scope: ${context} ${categories}${revision === undefined ? '' : `, revision ${revision}`}.`;
          }
        }
      } else if (rule.kind === 'external-resource') {
        if (identifier !== undefined && isWebUrl(identifier)) resolution = 'external';
        else note = 'Expected an absolute HTTP or HTTPS resource URL.';
      } else if (rule.kind === 'unclassified') {
        note = 'The target convention for this property is unspecified.';
      }
      const target = resolution === 'resolved' ? candidates[0] : undefined;
      const reference: ModelReference = {
        offset: value.node.offset,
        sourcePath: jsonPath(value),
        property:
          typeof value.key === 'string' && shape === 'governing-decision' ? value.key : row.key,
        identifier,
        kind: rule.kind,
        scope,
        locator,
        resolution,
        sources,
        target,
        candidates,
        note,
      };
      references.push(reference);
      if (owner !== undefined) {
        const outgoing = outgoingByObject.get(owner);
        if (outgoing) outgoing.push(reference);
        else outgoingByObject.set(owner, [reference]);
      }
      if (target) {
        const incoming = incomingByIdentity.get(target.identityOffset);
        if (incoming) incoming.push(reference);
        else incomingByIdentity.set(target.identityOffset, [reference]);
      }
    }
  }

  const resolved = references.filter((reference) => reference.resolution === 'resolved').length;
  const unresolved = references.filter((reference) => reference.resolution === 'unresolved').length;
  const ambiguous = references.filter((reference) => reference.resolution === 'ambiguous').length;

  return {
    elements,
    diagnostics,
    references,
    summary: {
      elements: elements.length,
      recognized: resolved + unresolved + ambiguous,
      resolved,
      unresolved,
      ambiguous,
    },
    outgoing: (element: ModelElement): readonly ModelReference[] =>
      outgoingByObject.get(element.node.offset) ?? [],
    incoming: (element: ModelElement): readonly ModelReference[] =>
      incomingByIdentity.get(element.identityOffset) ?? [],
  };
}
