import {
  defaultGraphOptions,
  dependencyPath,
  focusDependencies,
} from '../../features/dependencies/dependency-graph-data';
import {
  authorities,
  types,
  views,
  keyFor,
  type Authority,
  type Connection,
  type Relation,
  type Perspective,
  type Vertex,
  type Projection,
} from './projection';

export const nodeLimit = 18,
  linkLimit = 54;
export interface Lens {
  view: Perspective;
  categories: string[];
  relations: Relation[];
  origins: Authority[];
  incoming: boolean;
  outgoing: boolean;
  direct: boolean;
  indirect: boolean;
  verification: boolean;
  query: string;
  exactId: boolean;
}
const matches: Record<Perspective, RegExp> = {
  'System overview': /.*/,
  'Behaviour and workflow': /workflow|activity|use case|behaviour|action/i,
  'Concepts and data': /concept|entity|data|field/i,
  'External integrations': /contract|external|service|integration|component/i,
  'Rules and decisions': /decision|intent|rule|finding|constraint|question/i,
  'Verification and traceability': /verification|test|evidence|rule|decision|finding/i,
};
export function preset(p: Projection, view: Perspective = views[0]): Lens {
  return {
    view,
    categories: p.categories.filter((c) => matches[view].test(c)),
    relations: [...types],
    origins: [...authorities],
    incoming: true,
    outgoing: true,
    direct: true,
    indirect: false,
    verification: true,
    query: '',
    exactId: false,
  };
}
export function fits(v: Vertex, f: Lens) {
  const term = f.query.trim().toLowerCase();
  return (
    (!v.element || f.categories.includes(v.category)) &&
    f.origins.includes(v.authority) &&
    (f.verification || !['Verification test', 'Transport evidence'].includes(v.category)) &&
    (!term ||
      (f.exactId
        ? !!v.element && v.id.toLowerCase() === term
        : [v.id, v.name, v.description, v.category, v.path].some((s) =>
            s.toLowerCase().includes(term),
          )))
  );
}

export function indirectLinks(p: Projection, v: Vertex, filters: Lens) {
  if (
    !v.element ||
    !filters.indirect ||
    !filters.relations.includes('Computed dependency') ||
    (!filters.incoming && !filters.outgoing)
  )
    return { links: [], limited: false };
  const result = focusDependencies(p.dependencies, v.element.identityOffset, [], {
    ...defaultGraphOptions,
    direction:
      filters.incoming && filters.outgoing ? 'both' : filters.incoming ? 'incoming' : 'outgoing',
    depth: 3,
    maxNodes: 80,
    maxEdges: 160,
  });
  const links: Connection[] = [];
  for (const node of result.nodes) {
    const path = dependencyPath(result.predecessors, node);
    if (path.length < 2) continue;
    const incoming = path.every((s) => s.direction === 'incoming');
    const mixed = !incoming && !path.every((s) => s.direction === 'outgoing');
    const from = incoming ? keyFor(node) : v.key,
      to = incoming ? v.key : keyFor(node);
    links.push({
      key: 'via' + v.key + '-' + keyFor(node),
      source: from,
      target: to,
      type: 'Computed dependency',
      label: path.length + ' hops',
      status: 'Computed',
      undirected: mixed,
      detail: mixed
        ? 'Mixed orientations on an undirected neighbourhood walk. No directed dependency implied.'
        : 'Bounded traversal over resolved semantic references. No runtime execution implied.',
      path: v.path,
      via: path.map(
        (s) =>
          s.from.identifier +
          ' ' +
          (s.direction === 'incoming' ? '←' : '→') +
          ' ' +
          s.edge.reference.property +
          ' · ' +
          s.to.identifier +
          ' · ' +
          s.edge.reference.sourcePath,
      ),
    });
  }
  return { links, limited: result.omitted.limit + result.omitted.depth > 0 };
}

export function scopeGraph(p: Projection, key: string, lens: Lens, page = 0) {
  const focus = p.nodes.get(key);
  if (!focus) throw Error('Missing scope. Return to the feature.');
  const computed = indirectLinks(p, focus, lens);
  const contextual = focus.element || focus.diagnostic;
  const options = new Map<string, Vertex>();
  const candidates: Connection[] = [];
  const seen = new Set<string>();
  const groupVisible = (v: Vertex) =>
    !!v.group && p.groups.get(v.group)!.some((n) => fits(n, lens));
  if (!contextual) {
    for (const e of p.outgoing.get(key) ?? []) {
      const node = p.nodes.get(e.target)!;
      if (!lens.query.trim() || key !== p.root) {
        if (node.group ? groupVisible(node) : fits(node, lens)) options.set(node.key, node);
        candidates.push(e);
      }
    }
    if (lens.query.trim() && key === p.root) {
      for (const node of p.nodes.values())
        if ((node.element || node.diagnostic) && fits(node, lens)) options.set(node.key, node);
    }
  } else {
    for (const e of [
      ...(p.outgoing.get(key) ?? []),
      ...(p.incoming.get(key) ?? []),
      ...computed.links,
    ]) {
      if (seen.has(e.key)) continue;
      seen.add(e.key);
      if ((e.source !== key && !lens.incoming) || (e.target !== key && !lens.outgoing)) continue;
      if (!lens.relations.includes(e.type) || (!lens.direct && e.type !== 'Computed dependency'))
        continue;
      const n = p.nodes.get(e.target === key ? e.source : e.target)!;
      if (n.group || !fits(n, lens)) continue;
      if (n !== focus) options.set(n.key, n);
      candidates.push(e);
    }
  }
  const rows = [...options.values()];
  const pages = Math.max(1, Math.ceil(rows.length / nodeLimit));
  const start = Math.min(page, pages - 1) * nodeLimit;
  const shown = rows.slice(start, start + nodeLimit);
  const visible = new Set(shown.map((v) => v.key));
  visible.add(key);
  // The centre is a pinned boundary. Grouping and layout never enter dependency traversal.
  const edges = new Map<string, Connection>();
  let excess = 0;
  function include(edge: Connection) {
    if (
      edges.has(edge.key) ||
      !visible.has(edge.source) ||
      !visible.has(edge.target) ||
      !lens.relations.includes(edge.type)
    )
      return;
    if (edge.type !== 'Visual grouping' && !lens.direct && edge.type !== 'Computed dependency')
      return;
    if (edges.size >= linkLimit) {
      excess++;
      return;
    }
    edges.set(edge.key, edge);
  }
  for (const e of candidates) include(e);
  for (const v of shown)
    for (const e of p.outgoing.get(v.key) ?? []) {
      if (e.source !== key && e.target !== key && lens.incoming && lens.outgoing) include(e);
    }
  const total = contextual ? seen.size : (p.outgoing.get(key)?.length ?? 0);
  return {
    focus,
    nodes: [focus, ...shown],
    links: [...edges.values()],
    rows,
    shown,
    pages,
    start,
    limited: computed.limited,
    hidden: Math.max(0, total - candidates.length),
    overflow: excess,
    remaining: rows.length - shown.length,
    hiddenLinks: candidates.filter((e) => !edges.has(e.key)).length,
    contextual: !!contextual,
  };
}
export type ScopeGraph = ReturnType<typeof scopeGraph>;
