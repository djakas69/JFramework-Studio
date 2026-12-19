import type { ModelElement } from '../../core/model/element-index';
import type { ModelReference, SemanticIndex } from '../../core/model/semantic-index';

export type GraphDirection = 'incoming' | 'outgoing' | 'both';
export type GraphResolution = 'resolved' | 'unresolved' | 'ambiguous';

export interface DependencyEdge {
  readonly id: string;
  readonly source: ModelElement;
  readonly target: ModelElement | undefined;
  readonly reference: ModelReference;
}

export interface GraphOptions {
  readonly direction: GraphDirection;
  readonly depth: number;
  readonly maxNodes: number;
  readonly maxEdges: number;
  readonly category: string | null;
  readonly section: string | null;
  readonly status: string | null;
  readonly context: string | null;
  readonly property: string | null;
  readonly resolution: GraphResolution | null;
}

export const defaultGraphOptions: GraphOptions = {
  direction: 'both',
  depth: 1,
  maxNodes: 40,
  maxEdges: 80,
  category: null,
  section: null,
  status: null,
  context: null,
  property: null,
  resolution: null,
};

export function projectDependencies(index: SemanticIndex) {
  const elements = new Map(index.elements.map((element) => [element.identityOffset, element]));
  const incoming = new Map<number, DependencyEdge[]>();
  const outgoing = new Map<number, DependencyEdge[]>();
  const byReference = new Map<number, DependencyEdge[]>();
  const properties = new Set<string>();
  let withoutSource = 0;
  let incompatibleSources = 0;

  function add(
    map: Map<number, DependencyEdge[]>,
    element: ModelElement,
    edge: DependencyEdge,
  ): void {
    const adjacent = map.get(element.identityOffset);
    if (adjacent) adjacent.push(edge);
    else map.set(element.identityOffset, [edge]);
  }

  for (const reference of index.references) {
    if (
      reference.kind !== 'semantic' ||
      (reference.resolution !== 'resolved' &&
        reference.resolution !== 'unresolved' &&
        reference.resolution !== 'ambiguous')
    )
      continue;
    if (!reference.sources.length) withoutSource++;
    for (const source of reference.sources) {
      if (reference.target && source.context !== reference.target.context) {
        incompatibleSources++;
        continue;
      }
      const edge = {
        id: `edge-${source.identityOffset}-${reference.offset}`,
        source,
        target: reference.target,
        reference,
      };
      properties.add(reference.property);
      add(outgoing, source, edge);
      if (edge.target) add(incoming, edge.target, edge);
      const bindings = byReference.get(reference.offset);
      if (bindings) bindings.push(edge);
      else byReference.set(reference.offset, [edge]);
    }
  }
  return {
    elements,
    incoming,
    outgoing,
    byReference,
    properties: [...properties].sort(),
    withoutSource,
    incompatibleSources,
  };
}

export function focusDependencies(
  projection: ReturnType<typeof projectDependencies>,
  focus: number,
  expansions: readonly number[],
  options: GraphOptions,
) {
  const nodes = new Map<number, ModelElement>();
  const edges = new Map<string, DependencyEdge>();
  const diagnostics = new Set<string>();
  const hidden = new Map<string, 'filtered' | 'depth' | 'limit'>();
  const queue: { element: ModelElement; distance: number }[] = [];
  const predecessors = new Map<number, DependencyStep>();
  let omittedExpansions = 0;

  function matches(element: ModelElement): boolean {
    return (
      (options.category === null || element.category === options.category) &&
      (options.section === null || element.section === options.section) &&
      (options.status === null || element.status?.value === options.status) &&
      (options.context === null || element.context === options.context)
    );
  }

  for (const id of new Set([focus, ...expansions])) {
    const element = projection.elements.get(id);
    if (!element || (id !== focus && !matches(element))) continue;
    if (nodes.size >= options.maxNodes) {
      omittedExpansions++;
      continue;
    }
    nodes.set(id, element);
    queue.push({ element, distance: 0 });
  }

  const boundary: { edge: DependencyEdge; neighbor?: ModelElement }[] = [];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const { element, distance } = queue[cursor]!;
    const incoming = projection.incoming.get(element.identityOffset) ?? [];
    const outgoing = projection.outgoing.get(element.identityOffset) ?? [];
    const adjacent =
      options.direction === 'incoming'
        ? incoming
        : options.direction === 'outgoing'
          ? outgoing
          : [...incoming, ...outgoing];

    for (const edge of adjacent) {
      if (edges.has(edge.id)) continue;
      const neighbor = edge.source === element ? edge.target : edge.source;
      if (
        (options.property !== null && edge.reference.property !== options.property) ||
        (options.resolution !== null && edge.reference.resolution !== options.resolution) ||
        (neighbor && neighbor.identityOffset !== focus && !matches(neighbor))
      ) {
        hidden.set(edge.id, 'filtered');
        continue;
      }
      const newNode = !neighbor || !nodes.has(neighbor.identityOffset);
      if (newNode && distance >= options.depth) {
        boundary.push({ edge, neighbor });
        continue;
      }
      if (
        edges.size >= options.maxEdges ||
        (newNode && nodes.size + diagnostics.size >= options.maxNodes)
      ) {
        hidden.set(edge.id, 'limit');
        continue;
      }
      if (neighbor && newNode) {
        nodes.set(neighbor.identityOffset, neighbor);
        queue.push({ element: neighbor, distance: distance + 1 });
        predecessors.set(neighbor.identityOffset, {
          from: element,
          to: neighbor,
          edge,
          direction: edge.source === element ? 'outgoing' : 'incoming',
        });
      } else if (!neighbor) {
        diagnostics.add(edge.id);
      }
      edges.set(edge.id, edge);
      hidden.delete(edge.id);
    }
  }

  for (const { edge, neighbor } of boundary) {
    if (edges.has(edge.id)) continue;
    if (neighbor && nodes.has(neighbor.identityOffset)) {
      if (edges.size < options.maxEdges) {
        edges.set(edge.id, edge);
        hidden.delete(edge.id);
      } else hidden.set(edge.id, 'limit');
    } else if (!hidden.has(edge.id)) hidden.set(edge.id, 'depth');
  }
  const omitted = { filtered: 0, depth: 0, limit: 0 };
  for (const reason of hidden.values()) omitted[reason]++;
  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    diagnosticCount: diagnostics.size,
    omitted,
    omittedExpansions,
    predecessors,
  };
}

export interface DependencyStep {
  readonly from: ModelElement;
  readonly to: ModelElement;
  readonly edge: DependencyEdge;
  readonly direction: 'incoming' | 'outgoing';
}

export function dependencyPath(
  predecessors: ReadonlyMap<number, DependencyStep>,
  target: ModelElement,
): readonly DependencyStep[] {
  const path: DependencyStep[] = [];
  let step = predecessors.get(target.identityOffset);
  while (step) {
    path.push(step);
    step = predecessors.get(step.from.identityOffset);
  }
  return path.reverse();
}
