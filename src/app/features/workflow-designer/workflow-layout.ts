import { diagramEndpoints, type WorkflowDiagram } from './workflow-projection';

export interface DrawingEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly kind: 'sequence' | 'explicit';
  readonly label: string;
}

export function drawingEdges(diagram: WorkflowDiagram): DrawingEdge[] {
  const endpoints = diagramEndpoints(diagram);
  const explicit = diagram.transitions.flatMap(({ key, from, to, condition }): DrawingEdge[] => {
    const source = endpoints.get(from);
    const target = endpoints.get(to);
    return source && target
      ? [{ id: key, source, target, kind: 'explicit', label: condition }]
      : [];
  });
  const sequence = (diagram.activityOrder ?? []).flatMap((source, index, list): DrawingEdge[] => {
    const target = list[index + 1];
    return source && target
      ? [{ id: 'order:' + index, source, target, kind: 'sequence', label: '' }]
      : [];
  });
  return [...sequence, ...explicit];
}

/** Coordinates are local to the renderer. Invalid draft edges cannot prevent layout. */
export function workflowPositions(diagram: WorkflowDiagram, edges: readonly DrawingEdge[]) {
  const positions = new Map<string, { x: number; y: number }>();
  const sequence = diagram.activityOrder?.filter((key): key is string => key !== null) ?? [];
  if (sequence.length) {
    const columns = Math.min(3, sequence.length);
    sequence.forEach((key, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      positions.set(key, { x: (row % 2 ? columns - column - 1 : column) * 207, y: row * 84 });
    });
    const detached = diagram.nodes.filter(({ key }) => !positions.has(key));
    detached.forEach(({ key }, index) =>
      positions.set(key, {
        x: (index % columns) * 207,
        y: (Math.ceil(sequence.length / columns) + Math.floor(index / columns)) * 84 + 12,
      }),
    );
    return positions;
  }

  const outgoing = new Map<string, string[]>();
  const incoming = new Map(diagram.nodes.map(({ key }) => [key, 0]));
  const ranks = new Map<string, number>();
  for (const { source, target } of edges) {
    const children = outgoing.get(source) ?? [];
    children.push(target);
    outgoing.set(source, children);
    incoming.set(target, (incoming.get(target) ?? 0) + 1);
  }
  const queue = diagram.nodes.filter(({ key }) => incoming.get(key) === 0).map(({ key }) => key);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const source = queue[cursor]!;
    const rank = ranks.get(source) ?? 0;
    for (const target of outgoing.get(source) ?? []) {
      ranks.set(target, Math.max(ranks.get(target) ?? 0, rank + 1));
      const remaining = (incoming.get(target) ?? 1) - 1;
      incoming.set(target, remaining);
      if (remaining === 0) queue.push(target);
    }
  }

  const reached = new Set(queue);
  const fallbackRank = queue.reduce((max, key) => Math.max(max, ranks.get(key) ?? 0), -1) + 1;
  const rows = new Map<number, string[]>();
  diagram.nodes.forEach(({ key }) => {
    const rank = reached.has(key) ? (ranks.get(key) ?? 0) : fallbackRank;
    const row = rows.get(rank) ?? [];
    row.push(key);
    rows.set(rank, row);
  });
  let rowIndex = 0;
  for (const [, keys] of [...rows].sort(([a], [b]) => a - b)) {
    for (let start = 0; start < keys.length; start += 4) {
      const row = keys.slice(start, start + 4);
      row.forEach((key, index) =>
        positions.set(key, {
          x: (index - (row.length - 1) / 2) * 207,
          y: rowIndex * 86,
        }),
      );
      rowIndex++;
    }
  }
  return positions;
}
