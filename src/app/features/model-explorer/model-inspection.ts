import { entries, valueLabel, type JsonEntry, type LoadedModel } from '../../core/model/json-model';

export interface JsonRow extends JsonEntry {
  readonly depth: number;
  readonly parent: JsonRow | null;
  readonly childCount: number;
}

export function* walkModel(entry: JsonEntry): Iterable<JsonRow> {
  const stack: JsonRow[] = [
    {
      ...entry,
      depth: 0,
      parent: null,
      childCount: entry.node.children?.length ?? 0,
    },
  ];
  while (stack.length) {
    const row = stack.pop()!;
    yield row;
    const children = Array.from(entries(row.node));
    for (let index = children.length - 1; index >= 0; index--) {
      const child = children[index]!;
      stack.push({
        ...child,
        depth: row.depth + 1,
        parent: row,
        childCount: child.node.children?.length ?? 0,
      });
    }
  }
}

export function jsonPath(row: JsonRow): string {
  const segments: string[] = [];
  for (let current: JsonRow | null = row; current?.parent; current = current.parent) {
    const key = typeof current.key === 'number' ? current.key : JSON.stringify(current.key);
    segments.push(`[${key}]`);
  }
  return '$' + segments.reverse().join('');
}

export function searchModel(model: LoadedModel, rows: readonly JsonRow[], query: string) {
  const needle = query.trim().toLowerCase();
  const matches = new Set<JsonRow>();
  const context = new Set<JsonRow>();

  for (const row of rows) {
    const isValue = row.node.type !== 'object' && row.node.type !== 'array';
    const matchesKey =
      row.parent && typeof row.key === 'string' && row.key.toLowerCase().includes(needle);
    if (matchesKey || (isValue && valueLabel(model, row.node).toLowerCase().includes(needle))) {
      matches.add(row);
      for (
        let ancestor: JsonRow | null = row;
        ancestor && !context.has(ancestor);
        ancestor = ancestor.parent
      ) {
        context.add(ancestor);
      }
    }
  }
  return { matches, context };
}

export function modelStatistics(model: LoadedModel) {
  const root = model.root;
  const sections = Array.from(entries(root), (section) => ({
    ...section,
    count: 0,
  }));
  let objects = 1;
  let arrays = 0;
  let identifiable = 0;
  const statuses = new Map<string, number>();

  function countObject(node: JsonEntry['node']): void {
    let hasId = false;
    let status: string | undefined;
    for (const { key, node: property } of entries(node)) {
      if (key === 'id' || key === 'originalId') {
        hasId ||=
          property.type === 'number' ||
          (typeof property.value === 'string' && property.value.trim().length > 0);
      } else if (key === 'status' && typeof property.value === 'string' && property.value.trim()) {
        status ??= property.value;
      }
    }
    if (hasId) identifiable++;
    if (status !== undefined) statuses.set(status, (statuses.get(status) ?? 0) + 1);
  }

  countObject(root);
  for (const section of sections) {
    for (const { node } of walkModel(section)) {
      section.count++;
      if (node.type === 'object') {
        objects++;
        countObject(node);
      } else if (node.type === 'array') {
        arrays++;
      }
    }
  }
  return {
    sections,
    objects,
    arrays,
    identifiable,
    statuses: Array.from(statuses, ([label, count]) => ({ label, count })).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label),
    ),
  };
}
