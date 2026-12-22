import type { Node } from 'jsonc-parser';

export type JsonNode = Omit<Node, 'children' | 'parent' | 'value'> & {
  readonly children?: readonly JsonNode[];
  readonly value?: unknown;
};

export interface ModelFile {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number;
}

export interface ModelIssue {
  readonly severity: 'error' | 'warning';
  readonly message: string;
}

export interface ModelMetadata {
  readonly label: string;
  readonly node: JsonNode;
}

export interface LoadedModel {
  readonly file: ModelFile;
  readonly text: string;
  readonly root: JsonNode;
  readonly offset: number;
  readonly metadata: readonly ModelMetadata[];
  readonly issues: readonly ModelIssue[];
}

export interface JsonEntry {
  readonly key: string | number;
  readonly node: JsonNode;
}

export function* entries(node: JsonNode): Iterable<JsonEntry> {
  const children = node.children ?? [];
  if (node.type === 'array') {
    for (const [key, child] of children.entries()) yield { key, node: child };
  } else if (node.type === 'object') {
    for (const property of children) {
      const [key, value] = property.children ?? [];
      if (typeof key?.value === 'string' && value) yield { key: key.value, node: value };
    }
  }
}

export function rawValue(model: LoadedModel, node: JsonNode): string {
  const start = model.offset + node.offset;
  return model.text.slice(start, start + node.length);
}

export function valueLabel(model: LoadedModel, node: JsonNode): string {
  return typeof node.value === 'string' ? node.value : rawValue(model, node);
}

export function textValue(node: JsonNode): string | undefined {
  return typeof node.value === 'string' && node.value.trim() ? node.value : undefined;
}

export function declaredRevision(node: JsonNode): number | undefined {
  const revisions = [...entries(node)].filter(({ key }) => key === 'revision');
  const value = revisions[0]?.node.value;
  return revisions.length === 1 &&
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0
    ? value
    : undefined;
}
