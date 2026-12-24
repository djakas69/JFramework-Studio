import { linked, origin } from '../../core/solution-design/design';
import { Component, computed, inject, signal, linkedSignal } from '@angular/core';

import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { PlanningStore, designRoute, handoffBlocker } from '../../core/planning/planning-store';
import {
  canTarget,
  requiresTarget,
  investigation,
  itemStates,
  lifecycle,
  linkKey,
  linkOf,
  operations,
  investigationStates,
  solutions,
  transition,
  validTargets,
  validateDependencies,
  type BusinessRequest,
  type ChangePlan,
  type PlanItem,
  type Link,
  type Operation,
  type RequestStatus,
} from '../../core/planning/change-plan';
import type { ModelElement } from '../../core/model/element-index';
import { workflowText } from '../../core/model/workflow-model';
import { requestProjectDownload } from '../../shared/project-download';
import { ModelEvidenceLinks } from '../model-explorer/model-evidence-links';
import type { EvolutionChange } from '../../core/ai-workspace/reconciliation/evolution-request';
import type { DependencyStep } from '../dependencies/dependency-graph-data';
import { anchors, declaredText, labelFor, planningContext } from './planning-context';

@Component({
  selector: 'studio-business-requests',
  imports: [RouterLink, DatePipe, NgTemplateOutlet, ModelEvidenceLinks],
  templateUrl: './business-requests.html',
  styleUrl: './business-requests.scss',
})
export class BusinessRequests {
  protected readonly linked = linked;
  protected readonly origin = origin;
  protected records(id: string) {
    return (this.projects.project()?.designs ?? []).filter((d) => origin(d).itemId === id);
  }
  protected readonly store = inject(PlanningStore);
  protected readonly projects = this.store.projects;
  protected readonly models = this.store.models;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly requests = this.store.requests;
  protected readonly feature = this.store.feature;
  protected readonly kinds = Object.keys(operations) as Operation[];
  protected readonly classifications = solutions;
  protected readonly researchStates = investigationStates;
  protected readonly itemStates = itemStates;
  protected readonly lifecycle = lifecycle;
  protected readonly displayType = labelFor;
  protected readonly content = declaredText;
  protected value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  protected readonly key = linkKey;
  protected readonly keyFor = (element: ModelElement) => linkKey(linkOf(element));
  protected readonly isEditing = (record: BusinessRequest) => record.id === this.form()?.id;
  protected readonly stepLabel = (step: DependencyStep) => step.to.identifier;
  protected dependencyLabel(id: string) {
    return this.plan()?.items.find((item) => item.id === id)?.proposal ?? id;
  }
  protected changeId(change: EvolutionChange) {
    return 'ruleId' in change ? change.ruleId : change.workflow.id;
  }
  protected setFeature(record: BusinessRequest, id: string, included: boolean) {
    record.features = included
      ? [...new Set([...record.features, id])]
      : record.features.filter((feature) => feature !== id);
  }
  protected readonly message = signal('');
  protected readonly initialItem = this.route.snapshot.queryParamMap.get('item');
  protected readonly query = signal('');
  protected readonly group = signal('');
  protected readonly expanded = signal(false);
  protected readonly form = signal<BusinessRequest | null>(null);
  protected readonly draft = signal<PlanItem | null>(null);
  protected readonly categories = operations;
  protected readonly required = requiresTarget;
  private readonly projectId = computed(() => this.projects.project()?.metadata.id);
  protected readonly chosen = linkedSignal(() => {
    const project = this.projectId();
    const query = this.route.snapshot.queryParamMap;
    return project && (!query.get('project') || project === query.get('project'))
      ? query.get('request')
      : null;
  });
  protected readonly current = computed(
    () => this.requests().find((value) => value.id === this.chosen()) ?? this.requests()[0],
  );
  protected readonly plan = computed(() => this.current()?.plan);
  protected readonly locked = computed(
    () => this.current()?.status === 'Closed' || !!this.projects.busy(),
  );
  protected readonly stale = computed(() => {
    const plan = this.plan();
    return !!plan && this.store.stale(plan);
  });
  protected readonly editable = computed(() => !this.locked() && !this.stale());
  protected readonly all = computed(() =>
    [...this.store.elements().values()].filter((item): item is ModelElement => !!item),
  );
  protected readonly groups = computed(() => [...new Set(this.all().map(labelFor))].sort());
  protected readonly filtered = computed(() => {
    const term = this.query().trim().toLowerCase();
    return this.all().filter(
      (item) =>
        (!this.group() || this.group() === labelFor(item)) &&
        [item.identifier, item.name, declaredText(item), labelFor(item)].some((value) =>
          value?.toLowerCase().includes(term),
        ),
    );
  });
  protected readonly constraints = computed(() =>
    this.all().filter(
      (element) =>
        element.category === 'Business rule' &&
        (workflowText(element.node, 'constraintCategory') ||
          workflowText(element.node, 'constraintScope')),
    ),
  );
  protected readonly selected = computed(() => new Set(this.plan()?.selected.map(linkKey)));
  protected readonly startingPoints = computed(
    () => {
      const plan = this.plan();
      return plan && !this.stale() ? anchors(plan) : null;
    },
    {
      equal: (previous, current) =>
        previous === current ||
        (!!previous &&
          !!current &&
          previous.length === current.length &&
          previous.every((ref, index) => linkKey(ref) === linkKey(current[index]!))),
    },
  );
  protected readonly context = computed(() => {
    const refs = this.startingPoints(),
      index = this.store.index(),
      model = this.models.model();
    if (!refs || !index || !model) return null;
    const elements = this.store.elements();
    return planningContext(
      index,
      model,
      refs.flatMap((ref) => elements.get(linkKey(ref)) ?? []),
    );
  });
  protected readonly additionalRules = computed(
    () =>
      this.context()?.rules.filter(
        (rule) => !this.selected().has(this.keyFor(rule)) && !this.constraints().includes(rule),
      ) ?? [],
  );
  protected readonly missing = computed(() => {
    const plan = this.plan();
    return plan ? validTargets(plan, this.store.elements()) : [];
  });
  protected readonly matching = computed(() =>
    this.current()?.features.includes(this.feature()?.id ?? ''),
  );
  protected readonly decisionLabel = (element: ModelElement) =>
    element.revision ? ' · revision ' + element.revision : '';

  protected create(existing?: BusinessRequest) {
    const now = new Date().toISOString();
    this.message.set('');
    this.draft.set(null);
    this.form.set(
      existing
        ? structuredClone(existing)
        : {
            id: 'BRQ-' + crypto.randomUUID(),
            title: '',
            description: '',
            rationale: '',
            status: 'Draft',
            created: now,
            modified: now,
            features: this.feature() ? [this.feature()!.id] : [],
            plan: null,
            ...investigation(),
          },
    );
  }

  protected submit(record: BusinessRequest) {
    if (!record.title.trim() || !record.description.trim() || !record.rationale.trim())
      return this.message.set('Enter a title, description and business rationale.');
    const current = this.requests().find((item) => item.id === record.id);
    if (current && current.modified !== record.modified)
      return this.message.set('This request changed. Reopen it before editing.');
    if (record.plan && !record.features.includes(record.plan.feature))
      return this.message.set('Keep the feature referenced by this change plan.');
    const now = new Date().toISOString();
    if (this.feature() && !record.features.length)
      return this.message.set('Choose the affected feature from the active model.');
    if (
      this.store.save({ ...record, plan: current?.plan ?? null, created: current?.created ?? now })
    ) {
      this.select(record.id);
      this.message.set('Request recorded. Use Save Project to keep it in a portable snapshot.');
    }
  }
  protected select(id: string) {
    this.chosen.set(id);
    this.form.set(null);
    this.draft.set(null);
    this.expanded.set(false);
    this.query.set('');
    this.group.set('');
    this.message.set('');
  }
  protected changeStatus(next: RequestStatus) {
    const request = this.current();
    if (!request) return;
    try {
      if (this.stale() && ['Ready for semantic design', 'In semantic design'].includes(next))
        throw new Error('Review your analysis against the active revision first.');
      this.store.save(transition(request, next));
      this.message.set('Request status updated by explicit decision.');
      this.draft.set(null);
    } catch (error) {
      this.notice(error);
    }
  }
  protected startPlan() {
    const request = this.current();
    if (!request || request.plan || !this.matching()) return;
    try {
      this.store.save({
        ...request,
        plan: {
          id: 'PLAN-' + crypto.randomUUID(),
          ...this.store.binding(),
          objective: '',
          questions: '',
          decisions: '',
          researchNeeds: '',
          selected: [],
          items: [],
        },
      });
      this.expanded.set(true);
    } catch (error) {
      this.notice(error);
    }
  }
  protected update(patch: Partial<ChangePlan>) {
    const request = this.current();
    if (!request?.plan || this.locked()) return;
    this.store.save({ ...request, plan: { ...request.plan, ...patch } });
    this.message.set('');
  }
  protected revalidate() {
    const plan = this.plan();
    if (!plan || !this.matching() || this.locked()) return;
    try {
      if (this.missing().length)
        throw new Error(
          'Remove unresolved selections or update their item targets before continuing.',
        );
      const binding = this.store.binding();
      if (
        !window.confirm(
          'I have reviewed the selected elements, constraints and plan items against R' +
            binding.revision +
            '. Rebind this analysis and return to Under analysis?',
        )
      )
        return;
      this.store.save({
        ...this.current()!,
        status: 'Under analysis',
        plan: { ...plan, ...binding },
      });
      this.draft.set(null);
      this.expanded.set(true);
      this.message.set(
        'Analysis rebound to R' +
          binding.revision +
          '. Review the updated impact before another handoff.',
      );
    } catch (error) {
      this.notice(error);
    }
  }
  protected resolve(ref: Link) {
    return this.store.elements().get(linkKey(ref));
  }
  protected toggle(element: ModelElement) {
    const plan = this.plan();
    if (!plan || !this.editable()) return;
    const link = linkOf(element);
    if (this.selected().has(linkKey(link))) this.remove(link);
    else this.update({ selected: [...plan.selected, link] });
  }
  protected remove(link: Link) {
    this.update({
      selected: this.plan()!.selected.filter((item) => linkKey(item) !== linkKey(link)),
    });
  }
  protected edit(item?: PlanItem) {
    if (this.locked() || item?.result) return;
    this.draft.set(
      item
        ? structuredClone(item)
        : {
            id: 'ITEM-' + crypto.randomUUID(),
            operation: 'Add business rule',
            status: 'Proposed',
            target: null,
            proposal: '',
            rationale: '',
            dependencies: [],
            result: null,
            ...investigation(),
          },
    );
    this.message.set('');
  }
  protected targets(type: Operation) {
    return this.all().filter((element) => canTarget(type, element));
  }
  protected target(item: PlanItem, value: string) {
    const element = this.store.elements().get(value);
    item.target = element ? linkOf(element) : null;
  }
  protected dependency(item: PlanItem, id: string, checked: boolean) {
    item.dependencies = checked
      ? [...item.dependencies, id]
      : item.dependencies.filter((value) => value !== id);
  }
  protected saveItem(item: PlanItem) {
    const plan = this.plan();
    if (!plan || this.locked()) return;
    if (!item.proposal.trim() || !item.rationale.trim())
      return this.message.set('Enter the proposed change and its rationale.');
    if (
      (requiresTarget(item.operation) && !item.target) ||
      (item.target && !this.resolve(item.target))
    )
      return this.message.set('Select a current target from the model.');
    if (item.solution !== 'Known solution' && !item.question.trim())
      return this.message.set('Record the unresolved technical question.');
    const previous = plan.items.find((candidate) => candidate.id === item.id);
    if (this.stale() && !previous) return this.message.set('Revalidate analysis first.');
    const items = previous
      ? plan.items.map((value) => (value.id === item.id ? structuredClone(item) : value))
      : [...plan.items, structuredClone(item)];
    try {
      validateDependencies(items);
      this.update({ items });
      this.draft.set(null);
    } catch (error) {
      this.notice(error);
    }
  }
  protected inspectImpact(item: PlanItem) {
    if (this.stale()) return null;
    const seed = item.target ?? this.plan()?.selected[0];
    return seed ? this.resolve(seed) : null;
  }
  protected scenarioParams(item: PlanItem) {
    const target = item.target && this.resolve(item.target);
    return {
      ...this.params(item, target?.category === 'Verification test' ? target : undefined),
      section: 'functionalVerificationModel',
    };
  }
  protected launch(item: PlanItem) {
    const request = this.current(),
      plan = request?.plan;
    const designer = designRoute(item, this.store.elements());
    if (
      !designer ||
      !request ||
      !plan ||
      this.blocker(item) ||
      this.projects.busy() ||
      !this.models.activeAdoption()
    )
      return;
    void this.router.navigate([designer], {
      queryParams: {
        ...this.params(item, item.target ? (this.resolve(item.target) ?? undefined) : undefined),
        handoff: 'draft',
      },
    });
  }
  protected supported(item: PlanItem) {
    return designRoute(item, this.store.elements());
  }
  protected blocker(item: PlanItem) {
    if (this.stale()) return 'Revalidate against the active revision first.';
    if (!this.models.activeAdoption())
      return 'The existing designers require an adopted working revision.';
    if (!this.store.dependenciesSatisfied(this.plan()!, item))
      return 'Review dependencies. At least one required result is outside the active history path.';
    return handoffBlocker(this.current()!, item);
  }
  protected params(item?: PlanItem, element?: ModelElement) {
    const record = this.current();
    return {
      project: this.projects.project()?.metadata.id,
      request: record?.id,
      plan: record?.plan?.id,
      item: item?.id,
      revision: this.models.revision(),
      modified: record?.modified,
      element: element?.identityOffset,
      node: element?.node.offset,
    };
  }
  protected save() {
    void this.projects.save(requestProjectDownload);
  }
  private notice(issue: unknown) {
    this.message.set(issue instanceof Error ? issue.message : 'Planning operation failed.');
  }
}
