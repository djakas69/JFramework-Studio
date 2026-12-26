import { sha256 } from '../sha256';
import type { Planning } from '../planning/change-plan';
import type { Projection, Vertex } from './projection';

export const kinds = [
  'User interface',
  'Application service',
  'Integration',
  'External system',
  'Persistence',
  'Processing',
  'Other',
] as const;
export type Kind = (typeof kinds)[number];
export const meanings = [
  'Depends on',
  'Invokes',
  'Provides data to',
  'Consumes data from',
  'Integration association',
] as const;
export type Meaning = (typeof meanings)[number] | '';
export const actions = [
  'Return for clarification',
  'Review design',
  'Approve design',
  'Reject proposal',
] as const;
export type Action = (typeof actions)[number];
export interface Proposal {
  id: string;
  name: string;
  kind: Kind;
  purpose: string;
  references: string[];
  inputs: string;
  outputs: string;
  constraints: string;
  assumptions: string;
  questions: string;
  rationale: string;
}
export interface ProposedLink {
  id: string;
  from: string;
  to: string;
  kind: Meaning;
  meaning: string;
  rationale: string;
  constraints: string;
  questions: string;
}
export interface Content {
  objective: string;
  request: string;
  plan: string;
  item: string;
  exclusions: string;
  questions: string;
  decisions: string;
  verification: string;
  components: Proposal[];
  relationships: ProposedLink[];
}
export interface Base {
  project: string;
  feature: string;
  revision: number;
  digest: string;
}
export interface Review {
  action: Action;
  developer: string;
  timestamp: string;
  rationale: string;
  version: number;
  digest: string;
  contentDigest: string;
}
export interface Edition {
  version: number;
  content: Content;
  reviews: Review[];
}
export interface Draft extends Base {
  id: string;
  versions: Edition[];
}
export type Portfolio = readonly Draft[];
export const latest = (d: Draft) => d.versions.at(-1)!;
export const stage = (e: Edition) => e.reviews.at(-1)?.action ?? 'Draft';
export const designStatus = (v: Edition) =>
  ({
    'Approve design': 'Design approved',
    'Review design': 'Reviewed',
    'Return for clarification': 'Clarification needed',
    'Reject proposal': 'Rejected',
    Draft: 'Draft',
  })[stage(v)];
export const matchesBase = (d: Base, b: Base) =>
  d.project === b.project &&
  d.feature === b.feature &&
  d.revision === b.revision &&
  d.digest === b.digest;
export const blank = (): Content => ({
  objective: '',
  request: '',
  plan: '',
  item: '',
  exclusions: '',
  questions: '',
  decisions: '',
  verification: '',
  components: [],
  relationships: [],
});
export function component(): Proposal {
  return {
    id: 'CMP-' + crypto.randomUUID(),
    name: '',
    kind: 'Other',
    purpose: '',
    references: [],
    inputs: '',
    outputs: '',
    constraints: '',
    assumptions: '',
    questions: '',
    rationale: '',
  };
}
export function relationship(): ProposedLink {
  return {
    id: 'REL-' + crypto.randomUUID(),
    from: '',
    to: '',
    kind: '',
    meaning: '',
    rationale: '',
    constraints: '',
    questions: '',
  };
}
export function declarations(p: Projection) {
  const rows = new Map<string, Vertex>();
  const ambiguous = new Set<string>();
  for (const v of p.nodes.values()) {
    if (v.element?.context !== 'current') continue;
    if (rows.has(v.id)) ambiguous.add(v.id);
    rows.set(v.id, v);
  }
  for (const id of ambiguous) rows.delete(id);
  return rows;
}

// These are draft predicates only. A visual group or a trace record is never an architectural endpoint.
export function allowed(
  c: Content,
  existing: Map<string, Vertex>,
  from: string,
  to: string,
): Meaning[] {
  if (!from || !to || from === to) return [];
  const kind = (id: string) => c.components.find((v) => v.id === id)?.kind;
  const a = kind(from),
    b = kind(to);
  if (!a && !b) return [];
  const category = (id: string) => kind(id) ?? existing.get(id)?.category;
  const left = category(from),
    right = category(to);
  if (!left || !right) return [];
  const active = [
    'Workflow',
    'Workflow activity',
    'UI action',
    'Architecture component',
    'Service contract',
    'Application service',
    'Integration',
    'External system',
    'Processing',
    'User interface',
  ];
  const data = [...active, 'Persistence', 'Conceptual entity'];
  const result: Meaning[] = ['Depends on'];
  if (active.includes(left) && active.includes(right)) result.push('Invokes');
  if (data.includes(left) && data.includes(right))
    result.push('Provides data to', 'Consumes data from');
  if (
    [left, right].some((k) =>
      ['Integration', 'External system', 'Service contract', 'Architecture component'].includes(k),
    )
  )
    result.push('Integration association');
  return result;
}
export const symmetric = (kind: Meaning) => kind === 'Integration association';
export function removeComponent(c: Content, id: string, cascade = false) {
  const links = c.relationships.filter((e) => e.from !== id && e.to !== id);
  if (!cascade && links.length !== c.relationships.length)
    throw Error('Confirm removal of dependent proposals first.');
  return { ...c, components: c.components.filter((n) => n.id !== id), relationships: links };
}

// A placeholder identifies missing information. Only a developer can resolve it.
export function unanswered(text: string) {
  return (
    !text.trim() || /^(unknown|unresolved|tbd|tbc|undecided|pending|\?)[.!]?$/i.test(text.trim())
  );
}
export function validateContent(c: Content, p: Projection, planning?: Planning) {
  const errors: string[] = [],
    questions: string[] = [],
    gaps: string[] = [];
  const existing = declarations(p);
  if (!p.top.id.trim()) errors.push('Feature binding missing.');
  const names = new Set([...p.nodes.values()].map((v) => v.id.toLowerCase()));

  function identity(id: string) {
    if (!/^[A-Za-z][A-Za-z0-9._-]{0,95}$/.test(id) || names.has(id.toLowerCase()))
      errors.push('Invalid or duplicate identifier: ' + id);
    names.add(id.toLowerCase());
  }
  if (unanswered(c.objective)) errors.push('Enter a design objective.');
  const request = planning?.requests.find((b) => b.id === c.request);
  if (c.request && (!request || (request.features.length && !request.features.includes(p.top.id))))
    errors.push('Invalid business request for this feature.');
  if (
    !!c.plan !== !!c.item ||
    (c.item &&
      (!request?.plan ||
        request.plan.id !== c.plan ||
        request.plan.feature !== p.top.id ||
        !request.plan.items.some((i) => i.id === c.item)))
  )
    errors.push('Select a change plan item belonging to this feature and request.');
  if (!c.components.length) questions.push('Add a proposed component before review.');
  if (c.questions.trim()) questions.push(c.questions);
  if (unanswered(c.verification))
    gaps.push('Describe verification considerations and missing coverage.');
  if (unanswered(c.decisions))
    questions.push('Record technical decisions or their reviewed disposition.');
  for (const n of c.components) {
    identity(n.id);
    if (!kinds.includes(n.kind) || unanswered(n.name) || unanswered(n.purpose))
      errors.push(n.id + ': name, kind and responsibility are required.');
    if (
      new Set(n.references).size !== n.references.length ||
      n.references.some((r) => !existing.has(r))
    )
      errors.push(n.id + ': unknown, ambiguous or repeated declaration reference.');
    if (n.kind === 'Other' && !n.constraints.trim())
      questions.push(n.name + ': clarify the intended category.');
    if (unanswered(n.constraints)) questions.push(n.name + ': constraints unknown.');
    if (unanswered(n.rationale)) questions.push(n.name + ': rationale missing.');
    if (n.questions.trim()) questions.push(n.name + ': ' + n.questions);
    if (n.assumptions.trim()) questions.push(n.name + ': confirm assumptions · ' + n.assumptions);
    if (unanswered(n.inputs) || unanswered(n.outputs))
      gaps.push(n.name + ': unresolved inputs or outputs.');
    if (!n.references.length && !c.relationships.some((e) => e.from === n.id || e.to === n.id))
      questions.push(n.name + ': review traceability to the feature.');
  }
  const unique = new Set<string>(),
    arcs = new Map<string, string[]>();
  for (const e of c.relationships) {
    identity(e.id);
    if (!allowed(c, existing, e.from, e.to).includes(e.kind))
      errors.push(e.id + ': check endpoints, direction and relationship kind.');
    if (unanswered(e.meaning)) errors.push(e.id + ': specify the intended meaning.');
    if (unanswered(e.rationale) || unanswered(e.constraints))
      questions.push(e.id + ': provide rationale and constraint disposition.');
    if (e.questions.trim()) questions.push(e.id + ': ' + e.questions);
    const pair = [e.from, e.to];
    if (symmetric(e.kind)) pair.sort();
    const key = JSON.stringify([e.kind, ...pair]);
    if (unique.has(key)) errors.push('Duplicate relationship: ' + e.id);
    unique.add(key);
    if (e.kind === 'Depends on' || e.kind === 'Invokes') {
      const targets = arcs.get(e.from) ?? [];
      targets.push(e.to);
      arcs.set(e.from, targets);
    }
  }
  const pending = new Set<string>(),
    done = new Set<string>();
  function cyclic(id: string): boolean {
    if (pending.has(id)) return true;
    if (done.has(id)) return false;
    pending.add(id);
    if (arcs.get(id)?.some(cyclic)) return true;
    pending.delete(id);
    done.add(id);
    return false;
  }
  const cycle = [...arcs.keys()].some(cyclic);
  if (cycle && !c.decisions.trim()) questions.push('Review the proposed dependency cycle.');
  return {
    errors,
    questions,
    gaps,
    cycle,
    ready: !(errors.length + questions.length + gaps.length),
  };
}
export type Findings = ReturnType<typeof validateContent>;
export function revise(
  previous: Draft | undefined,
  base: Base,
  content: Content,
  findings: Findings,
): Draft {
  if (findings.errors.length) throw Error(findings.errors.join(' '));
  if (previous && !matchesBase(previous, base)) throw Error('Stale design base.');
  const versions = previous?.versions ?? [];
  return {
    ...base,
    id: previous?.id ?? 'VD-' + crypto.randomUUID(),
    versions: [
      ...versions,
      { version: versions.length + 1, content: structuredClone(content), reviews: [] },
    ],
  };
}
export async function designDigest(d: Draft, e: Edition) {
  return sha256(
    new TextEncoder().encode(
      JSON.stringify([d.id, d.project, d.feature, d.revision, d.digest, e.version, e.content]),
    ),
  );
}
export async function review(
  d: Draft,
  base: Base,
  findings: Findings,
  action: Action,
  developer: string,
  rationale: string,
): Promise<Draft> {
  if (!matchesBase(d, base)) throw Error('Stale design base.');
  const e = latest(d);
  if (e.reviews.some((row) => row.version !== e.version || row.digest !== d.digest))
    throw Error('Review binding mismatch.');
  if (!actions.includes(action) || !developer.trim() || !rationale.trim())
    throw Error('Identify the reviewer and provide a rationale.');
  if (stage(e) !== 'Draft' && stage(e) !== 'Review design')
    throw Error('Create a new draft version before further review.');
  if (action === 'Approve design' && (stage(e) !== 'Review design' || !findings.ready))
    throw Error('Review this exact version and resolve outstanding findings before approval.');
  if (action === 'Review design' && (stage(e) !== 'Draft' || findings.errors.length))
    throw Error('Review requires a structurally valid draft.');
  const contentDigest = await designDigest(d, e);
  if (e.reviews.some((row) => row.contentDigest !== contentDigest))
    throw Error('The saved content differs from the reviewed version.');
  const entry: Review = {
    action,
    developer,
    rationale,
    version: e.version,
    digest: d.digest,
    contentDigest,
    timestamp: new Date().toISOString(),
  };
  return { ...d, versions: [...d.versions.slice(0, -1), { ...e, reviews: [...e.reviews, entry] }] };
}
