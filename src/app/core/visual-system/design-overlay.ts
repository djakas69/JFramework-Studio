import { adjacent, type Projection, type Vertex, type Connection } from './projection';
import { indirectLinks, preset, type ScopeGraph } from './slice';
import { declarations, symmetric, type Content } from './design';

export function designGraph(
  p: Projection,
  view: ScopeGraph,
  c: Content,
  selection: string,
  choices: readonly Vertex[] = [],
) {
  const rows = declarations(p);
  const nodes = new Map<string, Vertex>();
  const links: Connection[] = [];
  const proposals = new Map<string, Vertex>();
  for (const n of c.components)
    proposals.set(n.id, {
      key: 'draft:' + n.id,
      id: n.id,
      name: n.name,
      description: n.purpose,
      category: n.kind,
      section: 'Proposal',
      authority: 'Proposed or unresolved',
      classification: 'Design proposal',
      status: 'Proposed',
      path: '',
      proposal: true,
    });
  const lookup = (id: string) => proposals.get(id) ?? rows.get(id);
  const ordered = [...c.relationships].sort(
    (a, b) => Number(b.id === selection) - Number(a.id === selection),
  );
  function include(v: Vertex | undefined) {
    if (v && nodes.size < 19) nodes.set(v.key, v);
  }
  include(view.focus);
  include(lookup(selection));
  // Place eligible canvas targets before background context in this bounded view.
  for (const node of choices.slice(0, 6)) include(node);
  for (const e of ordered) {
    const a = lookup(e.from),
      b = lookup(e.to);
    if (!a || !b || a === b || !e.kind || !e.meaning.trim() || links.length >= 54) continue;
    include(a);
    include(b);
    if (!nodes.has(a.key) || !nodes.has(b.key)) continue;
    links.push({
      key: 'draft:' + e.id,
      source: a.key,
      target: b.key,
      label: e.kind,
      type: 'Proposed relationship',
      status: 'Draft only',
      detail: e.meaning,
      path: e.id,
      undirected: symmetric(e.kind),
    });
  }
  for (const v of proposals.values()) include(v);
  for (const id of c.components.flatMap((n) => n.references)) include(rows.get(id));
  // Display category portals only when there is no design content to inspect.
  for (const node of view.nodes) if (!node.group || !c.components.length) include(node);
  const baseLinks = new Set(view.links);
  for (const v of nodes.values()) {
    if (view.nodes.includes(v)) continue;
    for (const edge of adjacent(p, v.key)) if (edge.type !== 'Visual grouping') baseLinks.add(edge);
  }
  for (const edge of baseLinks)
    if (nodes.has(edge.source) && nodes.has(edge.target) && links.length < 54) links.push(edge);
  return { ...view, nodes: [...nodes.values()], links };
}
export function impact(p: Projection, c: Content) {
  const rows = declarations(p);
  const direct = new Set([
    ...c.components.flatMap((n) => n.references),
    ...c.relationships.flatMap((e) => [e.from, e.to]),
  ]);
  const listed = [...direct].flatMap((id) => rows.get(id) ?? []);
  const facts = new Map<string, Connection>(),
    computed = new Map<string, Connection>();
  const related = new Map<string, Vertex>();
  const lens = { ...preset(p), indirect: true };
  let limited = false;
  for (const v of listed) {
    related.set(v.key, v);
    const walks = indirectLinks(p, v, lens);
    limited ||= walks.limited;
    for (const edge of adjacent(p, v.key)) {
      if (edge.type === 'Visual grouping') continue;
      facts.set(edge.key, edge);
      const other = p.nodes.get(edge.source === v.key ? edge.target : edge.source);
      if (other?.element) related.set(other.key, other);
    }
    for (const edge of walks.links) {
      computed.set(edge.key, edge);
      const other = p.nodes.get(edge.source === v.key ? edge.target : edge.source);
      if (other?.element) related.set(other.key, other);
    }
  }
  const context = [...related.values()];
  return {
    listed,
    facts: [...facts.values()],
    computed: [...computed.values()],
    context,
    limited,
    rules: context.filter((v) => v.category === 'Business rule'),
    decisions: context.filter((v) => v.category === 'Developer decision'),
    tests: context.filter((v) => v.category === 'Verification test'),
  };
}
