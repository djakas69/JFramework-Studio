import { isObject } from '../ai-workspace/artifact-json';
import { entries, type JsonNode } from './json-model';
import type { SemanticIndex } from './semantic-index';

export const workflowKinds = ['start', 'activity', 'decision', 'end'] as const;
export type WorkflowKind = (typeof workflowKinds)[number];

export interface WorkflowNode {
  readonly id: string;
  readonly kind: WorkflowKind;
  readonly name: string;
  readonly description: string;
}

export interface WorkflowTransition {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly condition: string;
}

export interface TargetWorkflow {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly businessRuleIds: readonly string[];
  readonly nodes: readonly WorkflowNode[];
  readonly transitions: readonly WorkflowTransition[];
}

export function workflowBusinessRules(index: SemanticIndex) {
  const rules = index.elements.filter(
    ({ context, category, identityProperty }) =>
      context === 'current' && category === 'Business rule' && identityProperty === 'id',
  );
  const counts = new Map<string, number>();
  for (const { identifier } of rules) counts.set(identifier, (counts.get(identifier) ?? 0) + 1);
  return rules.filter(({ identifier }) => counts.get(identifier) === 1);
}

export function modelProperty(node: JsonNode | undefined, name: string): JsonNode | undefined {
  const values = node ? [...entries(node)].filter(({ key }) => key === name) : [];
  return values.length === 1 ? values[0]?.node : undefined;
}

export function workflowText(node: JsonNode | undefined, name: string): string {
  const value = modelProperty(node, name)?.value;
  return typeof value === 'string' ? value : '';
}

export function nextWorkflowId(prefix: string, reserved: ReadonlySet<string>): string {
  let index = 1;
  while (reserved.has(prefix + String(index).padStart(3, '0'))) index++;
  return prefix + String(index).padStart(3, '0');
}

export function isWorkflowKind(value: unknown): value is WorkflowKind {
  return workflowKinds.some((kind) => kind === value);
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Workflow fields must be text.');
  return value;
}

function readArray<T>(raw: unknown, convert: (item: unknown) => T): T[] {
  if (!Array.isArray(raw)) throw new Error('Workflow collections must be arrays.');
  return raw.map(convert);
}

/** Normalize only supported fields. Request import compares the full canonical manifest. */
export function readTargetWorkflow(raw: unknown): TargetWorkflow {
  if (!isObject(raw)) throw new Error('A target workflow object is required.');
  return {
    id: text(raw['id']),
    name: text(raw['name']),
    description: text(raw['description']),
    businessRuleIds: readArray(raw['businessRuleIds'], text),
    nodes: readArray(raw['nodes'], (item) => {
      if (!isObject(item) || !isWorkflowKind(item['kind']))
        throw new Error('A workflow node has an unsupported kind.');
      return {
        id: text(item['id']),
        kind: item['kind'],
        name: text(item['name']),
        description: text(item['description']),
      };
    }),
    transitions: readArray(raw['transitions'], (item) => {
      if (!isObject(item)) throw new Error('A transition must be an object.');
      return {
        id: text(item['id']),
        from: text(item['from']),
        to: text(item['to']),
        condition: text(item['condition']),
      };
    }),
  };
}

export function validateTargetWorkflow(
  workflow: TargetWorkflow,
  existing: ReadonlySet<string>,
  availableRules: ReadonlySet<string>,
): string[] {
  const findings: string[] = [];
  if (!workflow.name.trim()) findings.push('Enter a workflow name.');
  if (workflow.nodes.length > 50 || workflow.transitions.length > 100)
    findings.push('A target workflow supports up to 50 nodes and 100 transitions.');
  const identifiers = new Set(existing);
  for (const id of [
    workflow.id,
    ...workflow.nodes.map(({ id }) => id),
    ...workflow.transitions.map(({ id }) => id),
  ]) {
    if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(id) || identifiers.has(id))
      findings.push('Invalid or duplicate identifier · ' + id);
    identifiers.add(id);
  }
  if (new Set(workflow.businessRuleIds).size !== workflow.businessRuleIds.length)
    findings.push('The workflow repeats a business rule.');
  for (const id of workflow.businessRuleIds)
    if (!availableRules.has(id)) findings.push('Unresolved business rule · ' + id);

  const nodes = new Map(workflow.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, WorkflowTransition[]>();
  const incoming = new Map<string, number>();
  for (const transition of workflow.transitions) {
    if (!nodes.has(transition.from) || !nodes.has(transition.to)) {
      findings.push('Missing transition endpoint · ' + transition.id);
      continue;
    }
    const group = outgoing.get(transition.from) ?? [];
    group.push(transition);
    outgoing.set(transition.from, group);
    incoming.set(transition.to, (incoming.get(transition.to) ?? 0) + 1);
  }
  const starts = workflow.nodes.filter(({ kind }) => kind === 'start');
  const ends = workflow.nodes.filter(({ kind }) => kind === 'end');
  if (starts.length !== 1 || ends.length !== 1) findings.push('Use exactly one Start and one End.');
  for (const node of workflow.nodes) {
    const edges = outgoing.get(node.id) ?? [];
    if (!node.name.trim()) findings.push('Enter a name for ' + node.id + '.');
    if (node.kind === 'start' && incoming.has(node.id))
      findings.push('Start cannot have incoming transitions.');
    if (node.kind === 'end' && edges.length) findings.push('End cannot have outgoing transitions.');
    if ((node.kind === 'start' || node.kind === 'activity') && edges.length !== 1)
      findings.push(node.name + ' needs exactly one outgoing transition.');
    if (node.kind === 'decision') {
      const conditions = edges.map(({ condition }) => condition.trim().toLowerCase());
      if (
        conditions.length < 2 ||
        conditions.includes('') ||
        new Set(conditions).size !== conditions.length
      )
        findings.push(node.name + ' needs at least two distinct, explicit branch conditions.');
    } else if (edges.some(({ condition }) => condition.trim())) {
      findings.push('Only Decision nodes can declare branch conditions · ' + node.name);
    }
  }

  const queue = [...nodes.keys()].filter((id) => !incoming.has(id));
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const { to } of outgoing.get(queue[cursor]!) ?? []) {
      const remaining = incoming.get(to)! - 1;
      incoming.set(to, remaining);
      if (remaining === 0) queue.push(to);
    }
  }
  if (queue.length !== nodes.size) findings.push('Workflow transitions must be acyclic.');

  if (starts.length === 1) {
    const reachable = new Set([starts[0]!.id]);
    for (const id of reachable) for (const { to } of outgoing.get(id) ?? []) reachable.add(to);
    for (const node of nodes.values())
      if (!reachable.has(node.id)) findings.push('Unreachable from Start · ' + node.name);
  }
  return findings;
}
