import type { ModelElement } from '../model/element-index';
import { entries, rawValue, type JsonNode, type LoadedModel } from '../model/json-model';
import { modelProperty, workflowText } from '../model/workflow-model';
import type { SemanticIndex, ModelReference } from '../model/semantic-index';
import { featureOf } from '../planning/change-plan';
import { declaredEvidence } from '../analysis/baseline-evidence';
import { projectDependencies } from '../../features/dependencies/dependency-graph-data';
import {
  projectWorkflows,
  diagramEndpoints,
} from '../../features/workflow-designer/workflow-projection';
import { labelFor, declaredText } from '../../features/business-requests/planning-context';

export const views = [
  'System overview',
  'Behaviour and workflow',
  'Concepts and data',
  'External integrations',
  'Rules and decisions',
  'Verification and traceability',
] as const;
export type Perspective = (typeof views)[number];
export const types = [
  'Containment',
  'Semantic reference',
  'Workflow transition',
  'Activity order',
  'Computed dependency',
  'Visual grouping',
] as const;
export type Relation = (typeof types)[number] | 'Proposed relationship';
export const authorities = [
  'Source fact',
  'Approved target',
  'Proposed or unresolved',
  'Other declaration',
] as const;
export type Authority = (typeof authorities)[number];
export interface Vertex {
  key: string;
  id: string;
  name: string;
  description: string;
  category: string;
  section: string;
  authority: Authority;
  classification: string;
  status: string;
  path: string;
  element?: ModelElement;
  node?: JsonNode;
  group?: string;
  proposal?: boolean;
  diagnostic?: string;
}
export interface Connection {
  key: string;
  source: string;
  target: string;
  type: Relation;
  label: string;
  path: string;
  status: string;
  reference?: ModelReference;
  detail: string;
  declaration?: ModelElement;
  via?: readonly string[];
  undirected?: boolean;
}
export function directed(link: Connection) {
  return link.type !== 'Visual grouping' && !link.undirected;
}
export const keyFor = (e: ModelElement) => 'n' + e.identityOffset;
function classify(e: ModelElement, kind: string, idx: SemanticIndex): Authority {
  if (/^(observedSourceFact|sourceFact|legacyObservation)$/i.test(kind)) return 'Source fact';
  if (
    e.category === 'Verification test' ||
    /proposal|proposed|unknown|unresolved/i.test(kind + ' ' + e.category + ' ' + e.status?.value)
  )
    return 'Proposed or unresolved';
  if (e.context === 'historical') return 'Other declaration';
  if (e.category === 'Developer decision')
    return e.status?.value === 'Approved' ? 'Approved target' : 'Proposed or unresolved';
  if (kind === 'developerIntent') {
    const binding = modelProperty(e.node, 'governingDecision');
    const decision = idx
      .outgoing(e)
      .find(
        (r) =>
          r.target?.category === 'Developer decision' &&
          r.property === 'decisionId' &&
          r.scope?.revision === modelProperty(binding, 'revision')?.value,
      )?.target;
    return decision?.status?.value === 'Approved' &&
      decision.revision === modelProperty(binding, 'revision')?.value
      ? 'Approved target'
      : 'Proposed or unresolved';
  }
  return 'Other declaration';
}

export function projectSystem(model: LoadedModel, index: SemanticIndex) {
  const nodes = new Map<string, Vertex>(),
    links = new Map<string, Connection>();
  const incoming = new Map<string, Connection[]>(),
    outgoing = new Map<string, Connection[]>();
  const feature = featureOf(model);
  const groups = new Map<string, Vertex[]>(),
    byNode = new Map<number, Vertex[]>();
  const root = 'feature',
    scope = modelProperty(model.root, 'featureScope');
  const read = (key: string) => {
    const entry = modelProperty(scope, key);
    return entry?.type === 'array'
      ? [...entries(entry)].flatMap(({ node }) =>
          typeof node.value === 'string' ? [node.value] : [],
        )
      : [];
  };
  const top: Vertex = {
    key: root,
    id: feature?.id ?? 'No declared identifier',
    name: feature?.name || model.file.name,
    description: workflowText(scope, 'objective') || workflowText(scope, 'description'),
    category: 'Feature scope',
    section: 'featureScope',
    authority: 'Other declaration',
    classification: '',
    status: '',
    path: scope ? '$["featureScope"]' : '$',
    node: scope ?? model.root,
  };
  nodes.set(root, top);
  function add(link: Omit<Connection, 'key'>) {
    const key = 'e' + links.size,
      edge = { ...link, key };
    links.set(key, edge);
    for (const [map, id] of [
      [outgoing, link.source],
      [incoming, link.target],
    ] as const) {
      const rows = map.get(id) ?? [];
      rows.push(edge);
      map.set(id, rows);
    }
  }
  for (const element of index.elements) {
    const category = labelFor(element);
    const kind = workflowText(element.node, 'classification');
    const row: Vertex = {
      key: keyFor(element),
      id: element.identifier,
      name: element.name ?? '',
      description: declaredText(element),
      category,
      section: element.section,
      authority: classify(element, kind, index),
      classification: kind,
      status: element.status?.value ?? '',
      path: element.path,
      element,
      node: element.node,
    };
    nodes.set(row.key, row);
    const names = groups.get(category) ?? [];
    names.push(row);
    groups.set(category, names);
    const bucket = byNode.get(element.node.offset) ?? [];
    bucket.push(row);
    byNode.set(element.node.offset, bucket);
  }
  const categories = [...groups.keys()].sort();
  const visual =
    'Visual navigation only. No declared ownership, deployment or execution is implied.';
  for (const category of categories) {
    const group = groups.get(category)!;
    const key = 'g' + categories.indexOf(category);
    nodes.set(key, {
      key,
      id: category,
      name: group.length + ' declarations',
      description: visual,
      category: 'Display group',
      group: category,
      section: '',
      authority: 'Other declaration',
      classification: '',
      status: '',
      path: '',
    });
    add({
      source: root,
      target: key,
      type: 'Visual grouping',
      label: 'Group',
      status: 'Projection',
      path: '',
      detail: visual,
    });
    for (const v of group)
      add({
        source: key,
        target: v.key,
        type: 'Visual grouping',
        label: 'Member',
        status: 'Projection',
        path: v.path,
        detail: visual,
      });
  }
  // Use JSON ranges to find the nearest parent. ID prefixes never imply ownership.
  const owners: Vertex[][] = [];
  for (const bucket of [...byNode.values()].sort(
    (a, b) => a[0]!.node!.offset - b[0]!.node!.offset,
  )) {
    const start = bucket[0]!.node!.offset;
    while (
      owners.length &&
      owners.at(-1)![0]!.node!.offset + owners.at(-1)![0]!.node!.length <= start
    )
      owners.pop();
    const parent = owners.at(-1);
    if (parent?.length === 1)
      for (const child of bucket)
        add({
          type: 'Containment',
          source: parent[0]!.key,
          target: child.key,
          label: 'Contains',
          status: 'Declared',
          path: child.path,
          detail: 'Nested declaration inside ' + parent[0]!.path,
        });
    owners.push(bucket);
  }
  const dependencies = projectDependencies(index);
  const diagnostics: ModelReference[] = [];
  for (const ref of index.references) {
    if (ref.kind !== 'semantic') continue;
    const edges = dependencies.byReference.get(ref.offset) ?? [];
    if (!edges.length) diagnostics.push(ref);
    for (const edge of edges) {
      const target = edge.target ? keyFor(edge.target) : 'missing' + ref.offset;
      if (!edge.target)
        nodes.set(target, {
          key: target,
          id: ref.identifier ?? 'Missing identifier',
          name: ref.resolution,
          description: ref.note ?? 'No unique current binding.',
          category: 'Reference issue',
          section: '',
          authority: 'Proposed or unresolved',
          classification: '',
          status: ref.resolution,
          path: ref.sourcePath,
          diagnostic: ref.resolution,
        });
      add({
        type: 'Semantic reference',
        source: keyFor(edge.source),
        target,
        label: ref.property,
        status: ref.resolution,
        path: ref.sourcePath,
        detail:
          ref.note ?? 'Declared model reference. Binding comes from the current semantic index.',
        reference: ref,
      });
    }
  }
  const workflowFacts = new Map<string, string[]>();
  let omitted = 0;
  for (const flow of projectWorkflows(model)) {
    const endpoints = diagramEndpoints(flow);
    const single = (key: string | null | undefined) => {
      if (!key) return;
      const rows = byNode.get(Number(key));
      return rows?.length === 1 ? rows[0] : undefined;
    };
    const steps = flow.activityOrder ?? [];
    for (let i = 1; i < steps.length; i++) {
      const a = single(steps[i - 1]),
        b = single(steps[i]);
      if (a && b)
        add({
          type: 'Activity order',
          source: a.key,
          target: b.key,
          label: 'Next listed',
          status: 'Derived',
          path: flow.path,
          detail:
            'Adjacent entries in declared activity order only. No inferred branch, exception or runtime transition.',
        });
      else omitted++;
    }
    for (const arc of flow.transitions) {
      const a = single(endpoints.get(arc.from)),
        b = single(endpoints.get(arc.to));
      const record = single(arc.key)?.element;
      if (!a || !b) {
        omitted++;
        continue;
      }
      add({
        type: 'Workflow transition',
        source: a.key,
        target: b.key,
        label: arc.condition || arc.id || 'Transition',
        path: arc.sourcePath ?? flow.path,
        status: 'Declared',
        detail: arc.condition
          ? 'Declared condition: ' + arc.condition
          : 'Explicit workflow transition. No condition supplied.',
        declaration: record,
      });
    }
    const owner = single(String(flow.node.offset));
    if (owner)
      workflowFacts.set(owner.key, [
        flow.observed
          ? 'Observed source sequence'
          : flow.target
            ? 'Declared target'
            : 'Declared workflow',
        flow.nodes.length + ' activities / nodes',
        flow.transitions.length + ' explicit transitions',
      ]);
  }
  return {
    root,
    nodes,
    links,
    groups,
    categories,
    top,
    incoming,
    outgoing,
    diagnostics,
    omitted,
    workflowFacts,
    dependencies,
    coverage: {
      areas: read('included'),
      excluded: read('excluded'),
      limitations: read('limitations'),
    },
  };
}
export type Projection = ReturnType<typeof projectSystem>;
export const adjacent = (p: Projection, key: string) => [
  ...(p.outgoing.get(key) ?? []),
  ...(p.incoming.get(key) ?? []),
];
export function evidenceAt(row: Vertex) {
  return row.node ? declaredEvidence(row.node, row.path) : [];
}
export function rawDeclaration(model: LoadedModel, v: Vertex) {
  return v.node ? rawValue(model, v.node) : '';
}
export const titleOf = (v: Vertex) => v.name || v.description || v.category;
