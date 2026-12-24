import { computed, inject, Injectable } from '@angular/core';
import type { Params } from '@angular/router';
import { ProjectWorkspaceStore } from '../project/project-workspace-store';
import { SemanticModel } from '../model/semantic-model';
import { workflowText } from '../model/workflow-model';
import {
  catalog,
  currentPlan,
  featureOf,
  linkKey,
  validTargets,
  type PlanningOrigin,
  type BusinessRequest,
  type ChangePlan,
  type PlanItem,
} from './change-plan';

export interface PlanningTicket {
  readonly origin: PlanningOrigin;
  readonly project: string;
  readonly epoch: number;
  readonly modified: string;
}

export function designRoute(item: PlanItem, elements: ReturnType<typeof catalog>) {
  if (item.operation === 'Add target workflow') return '/workflow-designer';
  if (item.operation !== 'Modify existing business rule' || !item.target) return null;
  const rule = elements.get(linkKey(item.target));
  return rule &&
    workflowText(rule.node, 'classification') === 'developerIntent' &&
    workflowText(rule.node, 'scopeTarget').trim()
    ? '/feature-designer'
    : null;
}

export function handoffBlocker(request: BusinessRequest, item: PlanItem) {
  if (item.result) return 'This item already has an adopted revision.';
  if (!['Ready for semantic design', 'In semantic design'].includes(request.status))
    return 'Move the request to Ready for semantic design or In semantic design explicitly.';
  if (item.solution !== 'Known solution')
    return 'Clarification or research is still required for this item.';
  if (item.status === 'Deferred' || item.status === 'Withdrawn') return 'This item is inactive.';
  if (
    item.dependencies.some(
      (id) => !request.plan?.items.find((candidate) => candidate.id === id)?.result,
    )
  )
    return 'An item dependency has no adopted result.';
  return '';
}

@Injectable({ providedIn: 'root' })
export class PlanningStore {
  readonly projects = inject(ProjectWorkspaceStore);
  readonly models = this.projects.models;
  readonly index = inject(SemanticModel).index;
  readonly feature = computed(() => featureOf(this.models.model()));
  readonly requests = computed(() => this.projects.project()?.planning?.requests ?? []);
  readonly elements = computed(() => {
    const index = this.index();
    return index ? catalog(index) : new Map<never, never>();
  });

  save(request: BusinessRequest) {
    const project = this.projects.project();
    if (!project || this.projects.busy()) return false;
    const previous = this.requests().find((record) => record.id === request.id);
    const modified = new Date(
      Math.max(Date.now(), previous ? Date.parse(previous.modified) + 1 : 0),
    ).toISOString();
    const update = { ...request, modified };
    const requests = previous
      ? this.requests().map((value) => (value.id === request.id ? update : value))
      : [...this.requests(), update];
    return this.projects.updatePlanning({
      version: '0.1',
      projectId: project.metadata.id,
      requests,
    });
  }

  binding() {
    const revision = this.models.activeId();
    const feature = this.feature();
    const base = revision && this.models.history()[revision - 1];
    if (!base || !feature) throw new Error('Open a working revision with a declared feature.');
    return {
      feature: feature.id,
      revision: base.id,
      revisionTime: base.timestamp,
      requiresReview: false,
    };
  }

  activeRevision(revision: number) {
    const { history, active } = this.models.session();
    for (let id = active; id !== null; id = history[id - 1]?.parent ?? null)
      if (id === revision) return true;
    return false;
  }

  stale(plan: ChangePlan) {
    const actual = this.requests().find((value) => value.plan?.id === plan.id)?.plan;
    return !!actual?.requiresReview || !currentPlan(plan, this.models.session());
  }

  capture(params: Params | undefined): PlanningTicket | undefined {
    if (!params?.['handoff']) return undefined;
    const request = this.requests().find((value) => value.id === params['request']);
    return {
      origin: { requestId: params['request'], planId: params['plan'], itemId: params['item'] },
      project: params['project'],
      epoch: Number(params['revision']),
      modified: params['modified'] === request?.modified ? (request?.modified ?? '') : '',
    };
  }

  resolve(ticket: PlanningTicket) {
    const request = this.requests().find((value) => value.id === ticket.origin.requestId);
    const plan = request?.plan;
    const item = plan?.items.find((value) => value.id === ticket.origin.itemId);
    if (
      !request ||
      !plan ||
      !item ||
      plan.id !== ticket.origin.planId ||
      request.modified !== ticket.modified ||
      ticket.project !== this.projects.project()?.metadata.id ||
      ticket.epoch !== this.models.revision() ||
      this.stale(plan) ||
      handoffBlocker(request, item) ||
      !this.dependenciesSatisfied(plan, item) ||
      validTargets(plan, this.elements()).length ||
      !designRoute(item, this.elements())
    )
      return null;
    return { request, plan, item };
  }

  dependenciesSatisfied(plan: ChangePlan, item: PlanItem) {
    return item.dependencies.every((id) => {
      const result = plan.items.find((candidate) => candidate.id === id)?.result;
      return !!result && this.activeRevision(result.revision);
    });
  }

  recordAdoption(origin: PlanningOrigin) {
    const adoption = this.models.activeAdoption();
    const saved = adoption?.reconciliation.evolution?.planning;
    const request = this.requests().find((value) => value.id === origin.requestId);
    const plan = request?.plan;
    if (
      !request ||
      !plan ||
      !adoption ||
      saved?.itemId !== origin.itemId ||
      saved.planId !== plan.id ||
      saved.requestId !== request.id ||
      this.projects.busy()
    )
      return false;
    const items = plan.items.map((item) =>
      item.id === origin.itemId && !item.result
        ? { ...item, result: { revision: adoption.resulting.revisionId, adoption: adoption.id } }
        : item,
    );
    return this.save({ ...request, plan: { ...plan, items } });
  }
}
