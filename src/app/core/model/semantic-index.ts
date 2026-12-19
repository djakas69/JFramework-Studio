import { textValue, type LoadedModel } from './json-model';
import {
  indexElements,
  type ElementContext,
  type IdentityDiagnostic,
  type ModelElement,
} from './element-index';
import { jsonPath, locationSegments, schemaPath, walkModel, type JsonRow } from './model-location';
import { referenceRule, type ReferenceKind } from './reference-rules';

export type Resolution = 'resolved' | 'unresolved' | 'ambiguous' | 'external' | 'unsupported';

export interface ReferenceScope {
  readonly category: string;
  readonly context: ElementContext;
}

export function resolveScopedReference(elements: readonly ModelElement[], scope: ReferenceScope) {
  const candidates = elements.filter(
    (element) => element.category === scope.category && element.context === scope.context,
  );
  const resolution =
    candidates.length === 1 ? 'resolved' : candidates.length ? 'ambiguous' : 'unresolved';
  return {
    candidates,
    resolution,
    target: resolution === 'resolved' ? candidates[0] : undefined,
  } as const;
}

export interface ModelReference {
  readonly offset: number;
  readonly sourcePath: string;
  readonly property: string;
  readonly identifier: string | undefined;
  readonly kind: ReferenceKind;
  readonly scope?: ReferenceScope;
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
    const allowsArray = rule.kind !== 'semantic' || rule.semantic.shape === 'array';
    const values = row.node.type === 'array' && allowsArray ? (arrayItems.get(row) ?? []) : [row];

    for (const value of values) {
      const identifier = textValue(value.node);
      let resolution: Resolution = 'unsupported';
      let candidates: readonly ModelElement[] = [];
      let note: string | undefined;
      let scope: ReferenceScope | undefined;
      if (rule.kind === 'semantic') {
        const supported =
          identifier !== undefined &&
          (rule.semantic.shape === 'array' ? row.node.type === 'array' : value === row);
        if (!supported) {
          note =
            rule.semantic.shape === 'array'
              ? 'Expected an array of non-blank identifier strings.'
              : 'Expected a non-blank identifier string.';
        } else {
          scope = { category: rule.semantic.category, context };
          ({ candidates, resolution } = resolveScopedReference(
            byIdentifier.get(identifier) ?? [],
            scope,
          ));
          if (resolution !== 'resolved')
            note = `Target scope: ${context} ${rule.semantic.category}.`;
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
        property: row.key,
        identifier,
        kind: rule.kind,
        scope,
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
