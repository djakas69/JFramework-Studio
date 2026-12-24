import type { ModelElement } from '../model/element-index';
import { modelProperty, workflowText } from '../model/workflow-model';
import type { LoadedModel } from '../model/json-model';
import type { ModelSessionSnapshot } from '../model/model-revision';
import { buildSemanticIndex, type SemanticIndex } from '../model/semantic-index';
import { isObject } from '../ai-workspace/artifact-json';

export interface PlanningOrigin {
  readonly requestId: string;
  readonly planId: string;
  readonly itemId: string;
}

export const lifecycle = {
  Draft: ['Under analysis', 'Closed'],
  'Under analysis': [
    'Requires clarification',
    'Requires technical research',
    'Ready for semantic design',
    'Closed',
  ],
  'Requires clarification': ['Under analysis', 'Requires technical research', 'Closed'],
  'Requires technical research': ['Under analysis', 'Requires clarification', 'Closed'],
  'Ready for semantic design': ['Under analysis', 'In semantic design', 'Closed'],
  'In semantic design': ['Under analysis', 'Closed'],
  Closed: ['Under analysis'],
} as const;
export type RequestStatus = keyof typeof lifecycle;

export const operations = {
  'Add business rule': null,
  'Modify existing business rule': 'Business rule',
  'Add target workflow': null,
  'Modify existing target workflow': 'Workflow',
  'Review conceptual model': 'Concept',
  'Review external contract': 'Service contract',
  'Review verification scenario': 'Verification test',
  'Resolve technical decision': 'Developer decision',
} as const;
export type Operation = keyof typeof operations;
export const solutions = [
  'Known solution',
  'Requires clarification',
  'Requires technical research',
] as const;
export const investigationStates = [
  'Not started',
  'In progress',
  'Awaiting evidence',
  'Findings recorded',
] as const;
export const itemStates = ['Proposed', 'Under review', 'Deferred', 'Withdrawn'] as const;
export interface Investigation {
  solution: (typeof solutions)[number];
  question: string;
  constraints: string;
  evidence: string;
  decision: string;
  research: (typeof investigationStates)[number];
}
export function investigation(): Investigation {
  return {
    solution: 'Requires clarification',
    question: '',
    constraints: '',
    evidence: '',
    decision: '',
    research: 'Not started',
  };
}
export interface Link {
  id: string;
  category: string;
}
export interface PlanItem extends Investigation {
  id: string;
  operation: Operation;
  target: Link | null;
  proposal: string;
  rationale: string;
  dependencies: string[];
  status: (typeof itemStates)[number];
  result: { revision: number; adoption: string } | null;
}
export interface ChangePlan {
  id: string;
  feature: string;
  revision: number;
  revisionTime: string;
  requiresReview: boolean;
  objective: string;
  questions: string;
  decisions: string;
  researchNeeds: string;
  selected: Link[];
  items: PlanItem[];
}
export interface BusinessRequest extends Investigation {
  id: string;
  title: string;
  description: string;
  rationale: string;
  features: string[];
  created: string;
  modified: string;
  status: RequestStatus;
  plan: ChangePlan | null;
}
export interface Planning {
  version: '0.1';
  projectId: string;
  requests: BusinessRequest[];
}

export function featureOf(model: LoadedModel | null) {
  const scope = modelProperty(model?.root, 'featureScope');
  const metadata = modelProperty(model?.root, 'metadata');
  const id = workflowText(scope, 'identifier') || workflowText(metadata, 'featureIdentifier');
  const name = workflowText(scope, 'name') || workflowText(metadata, 'feature');
  return id ? { id, name } : null;
}

export function linkOf(element: ModelElement): Link {
  return { id: element.identifier, category: element.category };
}

export function linkKey(ref: Link) {
  return JSON.stringify([ref.category, ref.id]);
}

export function catalog(index: SemanticIndex) {
  const result = new Map<string, ModelElement | null>();
  for (const element of index.elements) {
    if (element.context !== 'current' || element.identityProperty !== 'id') continue;
    const key = linkKey(linkOf(element));
    result.set(key, result.has(key) ? null : element);
  }
  return result;
}

export function requiresTarget(operation: Operation) {
  return (
    !!operations[operation] &&
    operation !== 'Resolve technical decision' &&
    operation !== 'Review conceptual model'
  );
}

export function canTarget(operation: Operation, element: ModelElement) {
  return (
    operations[operation] === element.category &&
    (operation !== 'Modify existing target workflow' ||
      workflowText(element.node, 'classification') === 'developerIntent')
  );
}

export function transition(request: BusinessRequest, next: RequestStatus) {
  if (!(lifecycle[request.status] as readonly string[]).includes(next))
    throw new Error('Unsupported request transition.');
  if (
    ['Ready for semantic design', 'In semantic design'].includes(next) &&
    (!request.plan?.items.length ||
      !request.plan.items.some(
        (item) =>
          item.solution === 'Known solution' &&
          !item.result &&
          ['Proposed', 'Under review'].includes(item.status),
      ))
  )
    throw new Error('Prepare at least one active known-solution item before moving to design.');
  return { ...request, status: next };
}

export function currentPlan(plan: ChangePlan, model: ModelSessionSnapshot) {
  const active = model.active && model.history[model.active - 1];
  return (
    !plan.requiresReview &&
    !!active &&
    active.id === plan.revision &&
    active.timestamp === plan.revisionTime &&
    featureOf(active.model)?.id === plan.feature
  );
}

export function validTargets(plan: ChangePlan, elements: ReturnType<typeof catalog>) {
  const missing = plan.selected.filter((ref) => !elements.get(linkKey(ref)));
  for (const item of plan.items) {
    if (!item.target || item.result) continue;
    const target = elements.get(linkKey(item.target));
    if (!target || !canTarget(item.operation, target)) missing.push(item.target);
  }
  return missing;
}

function check(condition: unknown): asserts condition {
  if (!condition)
    throw new Error(
      'Invalid project planning data. Check identities, references, lifecycle and adoption links.',
    );
}

function shape(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  check(
    isObject(value) &&
      Object.keys(value).length === keys.length &&
      keys.every((key) => Object.hasOwn(value, key)),
  );
}
function unique(values: string[]) {
  check(
    Array.isArray(values) &&
      values.every((value) => typeof value === 'string' && value.trim()) &&
      new Set(values).size === values.length,
  );
}
function date(value: string) {
  check(
    typeof value === 'string' &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value,
  );
}
function checkInvestigation(record: Investigation, keys: string[]) {
  shape(record, [...keys, ...Object.keys(investigation())]);
  check(solutions.includes(record.solution) && investigationStates.includes(record.research));
  for (const key of ['question', 'constraints', 'evidence', 'decision'] as const)
    check(typeof record[key] === 'string');
}
function reference(link: Link) {
  shape(link, ['category', 'id']);
  check(
    typeof link.id === 'string' &&
      !!link.id.trim() &&
      typeof link.category === 'string' &&
      !!link.category.trim(),
  );
  return linkKey(link);
}

export function validateDependencies(items: PlanItem[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const done = new Set<string>();
  const visiting = new Set<string>();
  if (byId.size !== items.length) throw new Error('Duplicate plan item identity.');
  function visit(id: string) {
    if (done.has(id)) return;
    const item = byId.get(id);
    if (!item || visiting.has(id))
      throw new Error(
        'Dependencies must reference another item in this plan and cannot form a cycle.',
      );
    visiting.add(id);
    item.dependencies.forEach(visit);
    visiting.delete(id);
    done.add(id);
  }
  for (const item of items) visit(item.id);
}

function validId(id: unknown, prefix: string): id is string {
  return (
    typeof id === 'string' &&
    id.startsWith(prefix + '-') &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id.slice(prefix.length + 1))
  );
}

export function readPlanningOrigin(raw: unknown): PlanningOrigin | undefined {
  if (raw === undefined) return undefined;
  shape(raw, ['requestId', 'planId', 'itemId']);
  const requestId = raw['requestId'],
    planId = raw['planId'],
    itemId = raw['itemId'];
  check(validId(requestId, 'BRQ') && validId(planId, 'PLAN') && validId(itemId, 'ITEM'));
  return Object.freeze({ requestId, planId, itemId });
}

export function validatePlanning(
  raw: unknown,
  projectId: string,
  model: ModelSessionSnapshot,
): Planning {
  shape(raw, ['version', 'projectId', 'requests']);
  check(
    raw['version'] === '0.1' && raw['projectId'] === projectId && Array.isArray(raw['requests']),
  );
  const ids = new Set<string>();
  function identity(id: string, prefix: string) {
    check(validId(id, prefix) && !ids.has(id));
    ids.add(id);
  }
  const snapshots = new Map<number, ReturnType<typeof catalog>>();
  const linked = new Set<number>();
  for (const request of raw['requests'] as BusinessRequest[]) {
    checkInvestigation(request, [
      'id',
      'title',
      'description',
      'rationale',
      'features',
      'created',
      'modified',
      'status',
      'plan',
    ]);
    identity(request.id, 'BRQ');
    date(request.created);
    date(request.modified);
    check(request.modified >= request.created && Object.hasOwn(lifecycle, request.status));
    for (const value of [request.title, request.description, request.rationale])
      check(typeof value === 'string' && !!value.trim());
    unique(request.features);
    check(request.features.length <= 1);
    const plan = request.plan;
    if (plan === null) {
      check(!['Ready for semantic design', 'In semantic design'].includes(request.status));
      continue;
    }
    shape(plan, [
      'id',
      'feature',
      'revision',
      'revisionTime',
      'requiresReview',
      'objective',
      'questions',
      'decisions',
      'researchNeeds',
      'selected',
      'items',
    ]);
    identity(plan.id, 'PLAN');
    date(plan.revisionTime);
    check(typeof plan.requiresReview === 'boolean');
    check(
      request.features.includes(plan.feature) &&
        Number.isSafeInteger(plan.revision) &&
        plan.revision > 0,
    );
    for (const value of [plan.objective, plan.questions, plan.decisions, plan.researchNeeds])
      check(typeof value === 'string');
    check(Array.isArray(plan.items) && Array.isArray(plan.selected));
    check(
      !['Ready for semantic design', 'In semantic design'].includes(request.status) ||
        !!plan.items.length,
    );
    unique(plan.selected.map(reference));
    for (const item of plan.items) {
      checkInvestigation(item, [
        'id',
        'operation',
        'target',
        'proposal',
        'rationale',
        'dependencies',
        'status',
        'result',
      ]);
      identity(item.id, 'ITEM');
      check(Object.hasOwn(operations, item.operation) && itemStates.includes(item.status));
      check(
        typeof item.proposal === 'string' &&
          !!item.proposal.trim() &&
          typeof item.rationale === 'string' &&
          !!item.rationale.trim(),
      );
      unique(item.dependencies);
      if (item.target !== null) reference(item.target);
      check(
        item.target
          ? item.target.category === operations[item.operation]
          : !requiresTarget(item.operation),
      );
      check(item.solution === 'Known solution' || !!item.question.trim());
      if (item.result !== null) {
        shape(item.result, ['revision', 'adoption']);
        const revision = model.history[item.result.revision - 1];
        const accepted = revision?.adoption;
        const evolution = accepted?.reconciliation.evolution;
        check(
          Number.isSafeInteger(item.result.revision) &&
            !linked.has(item.result.revision) &&
            accepted &&
            accepted.id === item.result.adoption &&
            accepted.feature.identifier === plan.feature &&
            evolution &&
            evolution.planning?.requestId === request.id &&
            evolution.planning.planId === plan.id &&
            evolution.planning.itemId === item.id &&
            evolution.base.projectId === projectId &&
            evolution.base.revisionId === revision?.parent &&
            item.solution === 'Known solution' &&
            ('ruleId' in evolution.change
              ? item.operation === 'Modify existing business rule' &&
                item.target?.id === evolution.change.ruleId
              : item.operation === 'Add target workflow'),
        );
        linked.add(item.result.revision);
      }
    }
    validateDependencies(plan.items);
    const base = model.history[plan.revision - 1];
    check(
      plan.requiresReview ||
        (base &&
          base.timestamp === plan.revisionTime &&
          !!model.active &&
          model.active === plan.revision),
    );
    if (base?.timestamp === plan.revisionTime) {
      check(featureOf(base.model)?.id === plan.feature);
      if (!snapshots.has(base.id)) snapshots.set(base.id, catalog(buildSemanticIndex(base.model)));
      check(!validTargets(plan, snapshots.get(base.id)!).length);
    }
  }
  for (const revision of model.history)
    if (revision.adoption?.reconciliation.evolution?.planning) check(linked.has(revision.id));
  return raw as unknown as Planning;
}
