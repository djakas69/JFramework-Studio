import { entries, rawValue, type JsonNode, type LoadedModel } from '../../model/json-model';

export const differenceKinds = ['Added', 'Removed', 'Modified', 'Unchanged'] as const;
export type DifferenceKind = (typeof differenceKinds)[number];

export interface Difference {
  readonly kind: DifferenceKind;
  readonly before: string | null;
  readonly after: string | null;
  readonly beforeNode?: JsonNode;
  readonly afterNode?: JsonNode;
  readonly section: string;
  readonly identifier?: string;
  readonly elementSummary?: boolean;
}

export function pointerContains(parent: string, child: string): boolean {
  return parent === child || child.startsWith(parent + '/');
}

function childPointer(parent: string, key: string | number): string {
  return parent + '/' + String(key).replaceAll('~', '~0').replaceAll('/', '~1');
}

function identity(node: JsonNode): string | undefined {
  if (node.type !== 'object') return undefined;
  const properties = new Map(Array.from(entries(node), (item) => [item.key, item.node.value]));
  for (const value of [properties.get('id'), properties.get('originalId')])
    if (typeof value === 'string' && value.trim()) return value;
  return undefined;
}

interface Side {
  readonly node: JsonNode;
  readonly pointer: string;
}

export function compareModelStructure(original: LoadedModel, reconciled: LoadedModel) {
  const records: Difference[] = [];
  const changes: Difference[] = [];
  const correspondence = new Map<number, number>();
  const duplicateIds: string[] = [];
  const reorderedArrays: string[] = [];

  function add(
    left: Side | undefined,
    right: Side | undefined,
    kind: DifferenceKind,
    identifier?: string,
    elementSummary = false,
  ) {
    const pointer = (right ?? left)!.pointer;
    const section = pointer.split('/')[1]?.replaceAll('~1', '/').replaceAll('~0', '~') || '(root)';
    const record = {
      kind,
      section,
      before: left?.pointer ?? null,
      after: right?.pointer ?? null,
      beforeNode: left?.node,
      afterNode: right?.node,
      identifier,
      elementSummary,
    };
    records.push(record);
    if (kind !== 'Unchanged' && !elementSummary) changes.push(record);
  }

  function compare(left: Side | undefined, right: Side | undefined, parentId?: string): void {
    const a = left?.node;
    const b = right?.node;
    if (!left || !right) {
      const side = (left ?? right)!;
      const id = identity(side.node);
      const children = [...entries(side.node)];
      // Named elements form a unit. Anonymous containers are expanded so a
      // trace for one child cannot conceal uncovered siblings.
      if (!id && children.length) {
        for (const { key, node } of children) {
          const child = { node, pointer: childPointer(side.pointer, key) };
          compare(left && child, right && child, parentId);
        }
      } else {
        add(left, right, left ? 'Removed' : 'Added', id ?? parentId);
      }
      return;
    }
    correspondence.set(left.node.offset, right.node.offset);
    const id = identity(right.node) ?? identity(left.node);
    if (a!.type !== b!.type) {
      add(left, right, 'Modified', id ?? parentId);
      return;
    }
    if (a!.type === 'array') {
      compareArray(left, right, id ?? parentId);
      if (!a!.children?.length && !b!.children?.length) add(left, right, 'Unchanged', parentId);
      return;
    }
    if (a!.type === 'object') {
      const before = new Map(Array.from(entries(a!), ({ key, node }) => [key, node]));
      const after = new Map(Array.from(entries(b!), ({ key, node }) => [key, node]));
      const keys = new Set([...before.keys(), ...after.keys()]);
      const start = changes.length;
      for (const key of keys) {
        const previous = before.get(key);
        const current = after.get(key);
        compare(
          previous && { node: previous, pointer: childPointer(left.pointer, key) },
          current && { node: current, pointer: childPointer(right.pointer, key) },
          id ?? parentId,
        );
      }
      if (id || !keys.size)
        add(left, right, changes.length > start ? 'Modified' : 'Unchanged', id ?? parentId, !!id);
      return;
    }
    const equal =
      a!.type === 'number'
        ? rawValue(original, a!) === rawValue(reconciled, b!)
        : a!.value === b!.value;
    add(left, right, equal ? 'Unchanged' : 'Modified', parentId);
  }

  function compareArray(left: Side, right: Side, owner?: string): void {
    const before = left.node.children ?? [];
    const after = right.node.children ?? [];
    const collect = (nodes: readonly JsonNode[]) => {
      const indexes = new Map<string, number>();
      for (const [index, node] of nodes.entries()) {
        const id = identity(node);
        if (!id) continue;
        if (indexes.has(id)) duplicateIds.push(`${left.pointer || '(root)'} · ${id}`);
        else indexes.set(id, index);
      }
      return indexes;
    };
    const start = duplicateIds.length;
    const a = collect(before);
    const b = collect(after);
    const matching = new Map<number, number>();
    const used = new Set<number>();
    if (duplicateIds.length === start) {
      for (const [id, index] of a) {
        const next = b.get(id);
        if (next !== undefined) {
          matching.set(index, next);
          used.add(next);
        }
      }
      const order = [...matching.values()];
      if (order.some((value, index) => index > 0 && value < order[index - 1]!))
        reorderedArrays.push(left.pointer || '');
    }
    const ambiguous = duplicateIds.length !== start;
    const remaining = after.flatMap((node, index) => (ambiguous || !identity(node) ? [index] : []));
    let offset = 0;
    for (const [index, node] of before.entries()) {
      if (!matching.has(index) && (ambiguous || !identity(node))) {
        const next = remaining[offset++];
        if (next !== undefined) {
          matching.set(index, next);
          used.add(next);
        }
      }
      const next = matching.get(index);
      compare(
        { node, pointer: childPointer(left.pointer, index) },
        next === undefined
          ? undefined
          : { node: after[next]!, pointer: childPointer(right.pointer, next) },
        owner,
      );
    }
    for (const [index, node] of after.entries())
      if (!used.has(index))
        compare(undefined, { node, pointer: childPointer(right.pointer, index) }, owner);
  }

  compare({ node: original.root, pointer: '' }, { node: reconciled.root, pointer: '' });
  return { records, changes, correspondence, duplicateIds, reorderedArrays };
}

export type ModelComparison = ReturnType<typeof compareModelStructure>;
