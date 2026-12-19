import { entries, valueLabel, type JsonEntry, type LoadedModel } from '../../core/model/json-model';
import { walkModel, type JsonRow } from '../../core/model/model-location';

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
