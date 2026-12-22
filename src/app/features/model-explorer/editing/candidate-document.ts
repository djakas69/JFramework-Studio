import type { ModelElement } from '../../../core/model/element-index';
import { rawValue, type LoadedModel } from '../../../core/model/json-model';
import { jsonPath, walkModel, type JsonRow } from '../../../core/model/model-location';
import type { SemanticIndex } from '../../../core/model/semantic-index';
import { eligibleElement, protectedKey, protectedLocation, scalarProperties } from './edit-policy';

export type EditOperation = 'modify-property' | 'rename' | 'remove';
export interface EditDraft {
  readonly operation: EditOperation;
  readonly elementOffset: number | null;
  readonly propertyOffset: number | null;
  readonly value: string;
  readonly reason: string;
  readonly updateReferences: boolean;
  readonly allowTypeChange: boolean;
}

export const emptyDraft: EditDraft = {
  operation: 'modify-property',
  elementOffset: null,
  propertyOffset: null,
  value: '',
  reason: '',
  updateReferences: false,
  allowTypeChange: false,
};

interface Patch {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface EditLocation {
  readonly path: string;
  readonly offset: number;
  readonly before: string;
  readonly after: string | null;
  readonly kind: 'property' | 'identity' | 'reference' | 'removal';
}

export interface PreparedDocument {
  readonly target: ModelElement;
  readonly locations: readonly EditLocation[];
  readonly patches: readonly Patch[];
  readonly text: string;
}

export function sourceRows(model: LoadedModel) {
  return new Map(
    Array.from(walkModel({ key: '$', node: model.root }), (row) => [row.node.offset, row]),
  );
}

function removalPatches(model: LoadedModel, row: JsonRow): Patch[] | null {
  const parent = row.parent!;
  const siblings = parent.node.children ?? [];
  const position = siblings.findIndex(
    (node) => node === row.node || node.children?.[1] === row.node,
  );
  if (position < 0) return null;
  const declaration = siblings[position]!;
  const start = declaration.offset;
  const end = start + declaration.length;
  const previous = siblings[position - 1];
  const next = siblings[position + 1];
  if (!previous && !next) return [{ start, end, text: '' }];
  const left = next ? end : previous!.offset + previous!.length;
  const right = next?.offset ?? start;
  const separator = model.text.slice(model.offset + left, model.offset + right);
  if (!/^\s*,\s*$/.test(separator)) return null;
  const comma = left + separator.indexOf(',');
  return [
    { start, end, text: '' },
    { start: comma, end: comma + 1, text: '' },
  ];
}

export function prepareDocument(
  model: LoadedModel,
  index: SemanticIndex,
  draft: EditDraft,
): PreparedDocument | { readonly error: string } {
  const rows = sourceRows(model);
  const target = index.elements.find((element) => element.identityOffset === draft.elementOffset);
  const owner = target && rows.get(target.node.offset);
  if (!target || !owner || !eligibleElement(target, owner))
    return {
      error: 'Select an eligible current element. Historical and provenance records are protected.',
    } as const;
  if (!draft.reason.trim()) return { error: 'Enter a reason for the transaction.' } as const;

  let patches: Patch[] = [];
  const locations: EditLocation[] = [];
  function replace(row: JsonRow, text: string, kind: EditLocation['kind']): void {
    patches.push({ start: row.node.offset, end: row.node.offset + row.node.length, text });
    locations.push({
      path: jsonPath(row),
      offset: row.node.offset,
      before: rawValue(model, row.node),
      after: text,
      kind,
    });
  }

  if (draft.operation === 'modify-property') {
    const property = scalarProperties(model, rows, target).find(
      (item) => item.offset === draft.propertyOffset,
    );
    if (!property)
      return {
        error:
          'Select an editable scalar property. Identity, status and provenance fields are protected.',
      } as const;
    const value = draft.value.trim();
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      return { error: 'Enter a valid JSON scalar. Quote JSON strings.' } as const;
    }
    const type = parsed === null ? 'null' : typeof parsed;
    if (!['string', 'number', 'boolean', 'null'].includes(type)) {
      return { error: 'Enter a JSON string, number, boolean or null.' } as const;
    }
    if (type !== property.type && !draft.allowTypeChange)
      return {
        error: `Enter a JSON ${property.type}. This editor preserves the property's type.`,
      } as const;
    if (property.before === value)
      return { error: 'Enter a value that changes the selected property.' } as const;
    replace(rows.get(property.offset)!, value, 'property');
  } else if (draft.operation === 'rename') {
    if (!draft.value.trim() || draft.value === target.identifier) {
      return { error: 'Enter a distinct, non-blank identifier.' } as const;
    }
    const value = JSON.stringify(draft.value);
    replace(rows.get(target.identityOffset)!, value, 'identity');
    if (draft.updateReferences) {
      for (const reference of index.incoming(target)) {
        if (reference.locator === 'pointer') continue;
        const row = rows.get(reference.offset);
        if (
          !row ||
          row.node.type !== 'string' ||
          protectedLocation(row) ||
          reference.sources.some((source) => source.context === 'historical')
        ) {
          return {
            error:
              'A uniquely bound reference is protected. Studio cannot prepare all requested updates.',
          } as const;
        }
        replace(row, value, 'reference');
      }
    }
  } else if (draft.operation === 'remove') {
    if (target.category === 'Other element')
      return { error: 'Removal requires a recognized element collection.' } as const;
    for (const descendant of walkModel({ key: '$', node: owner.node })) {
      if (descendant.parent && protectedKey(descendant.key)) {
        return {
          error:
            'The subtree includes historical or provenance declarations and cannot be removed here.',
        } as const;
      }
    }
    const removal = removalPatches(model, owner);
    if (!removal)
      return { error: 'The source declaration cannot be removed unambiguously.' } as const;
    patches = removal;
    const declaration = removal[0]!;
    locations.push({
      path: target.path,
      offset: owner.node.offset,
      before: model.text.slice(model.offset + declaration.start, model.offset + declaration.end),
      after: null,
      kind: 'removal',
    });
  } else return { error: 'Choose a supported editing operation.' } as const;

  patches.sort((a, b) => a.start - b.start);
  const pieces: string[] = [];
  let cursor = 0;
  for (const patch of patches) {
    const start = model.offset + patch.start;
    const end = model.offset + patch.end;
    if (start < cursor || end < start || end > model.text.length)
      return { error: 'Prepared source ranges overlap or are invalid.' } as const;
    pieces.push(model.text.slice(cursor, start), patch.text);
    cursor = end;
  }
  pieces.push(model.text.slice(cursor));
  return { target, locations, patches, text: pieces.join('') } as const;
}

export function candidateOffset(offset: number, patches: readonly Patch[]): number | undefined {
  let shift = 0;
  for (const patch of patches) {
    if (offset < patch.start) break;
    if (offset < patch.end)
      return offset === patch.start && patch.text ? offset + shift : undefined;
    shift += patch.text.length - (patch.end - patch.start);
  }
  return offset + shift;
}
