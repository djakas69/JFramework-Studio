import { DOCUMENT } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { linkedModelOffset } from '../../core/model/model-link';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { isObject } from '../../core/ai-workspace/artifact-json';
import {
  assessmentStatuses,
  initialAssessment,
} from '../../core/ai-workspace/reconciliation-review/review-export';
import type { ModelElement } from '../../core/model/element-index';
import { entries, rawValue, valueLabel, type JsonNode } from '../../core/model/json-model';
import { readableStatus } from '../../core/model/model-presentation';
import { SemanticModel } from '../../core/model/semantic-model';
import {
  isWorkflowKind,
  nextWorkflowId,
  validateTargetWorkflow,
  workflowBusinessRules,
  workflowKinds,
  workflowText,
  type TargetWorkflow,
  type WorkflowNode,
  type WorkflowTransition,
} from '../../core/model/workflow-model';
import { requestProjectDownload } from '../../shared/project-download';
import { FeatureEvolutionStore } from '../feature-designer/feature-evolution-store';
import { ModelEvidenceLinks } from '../model-explorer/model-evidence-links';
import { WorkflowCanvas } from './workflow-canvas';
import { workflowImpact } from './workflow-impact';
import { diagramEndpoints, projectWorkflows, type WorkflowDiagram } from './workflow-projection';

type DisplayMode = 'normal' | 'expanded' | 'fullscreen';

@Component({
  selector: 'studio-workflow-designer',
  imports: [RouterLink, WorkflowCanvas, ModelEvidenceLinks],
  providers: [FeatureEvolutionStore],
  templateUrl: './workflow-designer.html',
  styleUrl: './workflow-designer.scss',
  host: {
    '(document:fullscreenchange)': 'fullscreenChanged()',
    '(document:keydown.escape)': 'escapeDisplay($event)',
  },
})
export class WorkflowDesigner {
  protected readonly flow = inject(FeatureEvolutionStore);
  protected readonly models = this.flow.projects.models;
  protected readonly index = inject(SemanticModel).index;
  protected readonly assessmentStatuses = assessmentStatuses;
  protected readonly initial = initialAssessment;
  protected readonly kinds = workflowKinds;
  protected readonly raw = rawValue;
  protected readonly status = readableStatus;
  protected readonly origin = signal<number | null>(null);
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly edit = signal<TargetWorkflow | null>(null);
  protected readonly editingRevision = signal<number | null>(null);
  protected readonly rationale = signal('');
  protected readonly validation = signal<readonly string[] | null>(null);
  protected readonly mode = signal<DisplayMode>('normal');
  protected readonly inspectorOpen = signal(true);
  private readonly libraryByMode = signal({ normal: true, expanded: false, fullscreen: false });
  protected readonly libraryOpen = computed(() => this.libraryByMode()[this.mode()]);
  private readonly document = inject(DOCUMENT);
  private readonly workspace = viewChild<ElementRef<HTMLElement>>('workspace');
  private readonly inspectorTitle = viewChild<ElementRef<HTMLElement>>('inspectorTitle');
  private nativeFullscreen = false;
  private readonly spentIds = new Set<string>();

  protected readonly workflows = computed(() => {
    const model = this.models.model();
    return model ? projectWorkflows(model) : [];
  });
  protected readonly active = computed(
    () => this.workflows().find(({ node }) => node.offset === this.origin()) ?? this.workflows()[0],
  );
  protected readonly diagram = computed<WorkflowDiagram>(() => {
    const draft = this.edit();
    if (!draft) return this.active() ?? { nodes: [], transitions: [] };
    return {
      nodes: draft.nodes.map((node) => ({ ...node, key: node.id, source: undefined })),
      transitions: draft.transitions.map((transition) => ({
        ...transition,
        key: transition.id,
        source: undefined,
      })),
    };
  });
  protected readonly diagramIdentity = computed(
    () => this.edit()?.id ?? this.models.revision() + ':' + this.active()?.node.offset,
  );
  protected readonly activityNodes = computed(() =>
    this.diagram().nodes.filter(({ kind }) => kind !== 'exception'),
  );
  protected readonly exceptionNodes = computed(() =>
    this.diagram().nodes.filter(({ kind }) => kind === 'exception'),
  );
  protected readonly hasSequence = computed(
    () =>
      this.diagram().activityOrder?.some((key, index, list) => !!key && !!list[index + 1]) ?? false,
  );
  protected readonly pickedNode = computed(() =>
    this.diagram().nodes.find(({ key }) => key === this.selectedKey()),
  );
  protected readonly pickedEdge = computed(() =>
    this.diagram().transitions.find(({ key }) => key === this.selectedKey()),
  );
  protected readonly unresolvedTransitions = computed(() => {
    const diagram = this.diagram();
    const keys = diagramEndpoints(diagram);
    return diagram.transitions.filter(({ from, to }) => !keys.get(from) || !keys.get(to));
  });
  protected readonly rules = computed(() => {
    const index = this.index();
    return index ? workflowBusinessRules(index) : [];
  });
  protected readonly stale = computed(
    () => this.editingRevision() !== null && this.editingRevision() !== this.models.revision(),
  );
  protected readonly editable = computed(
    () => !!this.edit() && !this.stale() && !this.flow.busy() && !this.flow.draft()?.request,
  );
  protected readonly declaration = computed(() => {
    if (this.edit()) return undefined;
    const source = this.active()?.node;
    return this.index()?.elements.find(
      ({ node, category }) => source === node && category === 'Workflow',
    );
  });
  protected readonly references = computed(() => {
    const index = this.index();
    const declaration = this.declaration();
    if (!index || !declaration) return [];
    const source = this.pickedNode()?.source ?? this.pickedEdge()?.source;
    const selected = index.elements.find(({ node }) => node === source);
    const elements = selected ? [declaration, selected] : [declaration];
    const references = elements.flatMap((element) => [
      ...index.outgoing(element).map((reference) => ({
        reference,
        element: reference.target,
        direction: 'Outgoing',
      })),
      ...index.incoming(element).map((reference) => ({
        reference,
        element: reference.sources[0],
        direction: 'Incoming',
      })),
    ]);
    return [
      ...new Map(references.map((item) => [item.direction + item.reference.offset, item])).values(),
    ];
  });
  protected readonly ruleIds = computed(
    () =>
      this.edit()?.businessRuleIds ??
      this.references().flatMap(({ reference }) =>
        reference.property === 'businessRuleIds' && reference.target
          ? [reference.target.identifier]
          : [],
      ),
  );
  protected readonly ruleContext = computed(() =>
    this.rules().filter(({ identifier }) => this.ruleIds().includes(identifier)),
  );
  protected readonly impact = computed(() => {
    const index = this.index();
    const model = this.models.model();
    return (
      this.flow.draft()?.workflowImpact ??
      (index && model && this.ruleIds().length
        ? workflowImpact(index, model, this.ruleIds())
        : null)
    );
  });
  protected readonly priorVerification = computed(() => {
    const raw = this.models.activeAdoption()?.review.data['functionalVerification'];
    return Array.isArray(raw) ? raw.filter(isObject) : [];
  });

  protected toggleLibrary(): void {
    const mode = this.mode();
    this.libraryByMode.update((panels) => ({ ...panels, [mode]: !panels[mode] }));
  }

  protected async changeDisplay(mode: DisplayMode): Promise<void> {
    const workspace = this.workspace()?.nativeElement;
    this.mode.set(mode);
    if (mode === 'fullscreen') {
      this.inspectorOpen.set(true);
      if (workspace?.requestFullscreen) {
        try {
          await workspace.requestFullscreen();
        } catch {
          // The same workspace stays enlarged in browsers that disallow fullscreen.
        }
      }
    } else {
      if (mode === 'expanded') this.inspectorOpen.set(true);
      if (workspace && this.document.fullscreenElement === workspace) {
        await this.document.exitFullscreen?.();
      }
    }
  }

  protected fullscreenChanged(): void {
    const workspace = this.workspace()?.nativeElement;
    const entered = !!workspace && this.document.fullscreenElement === workspace;
    if (entered && this.mode() !== 'fullscreen') {
      void this.document.exitFullscreen?.();
    } else if (this.nativeFullscreen && !entered && this.mode() === 'fullscreen') {
      this.mode.set('normal');
    }
    this.nativeFullscreen = entered;
  }

  protected escapeDisplay(event: Event): void {
    if (this.mode() === 'fullscreen' && !this.nativeFullscreen && !event.defaultPrevented) {
      this.mode.set('normal');
    }
  }

  protected focusInspector(): void {
    this.inspectorOpen.set(true);
    requestAnimationFrame(() => this.inspectorTitle()?.nativeElement.focus());
  }

  private readonly params = inject(ActivatedRoute, { optional: true })?.snapshot;
  protected readonly ticket = this.flow.planning.capture(this.params?.queryParams);
  protected readonly planned = computed(() =>
    this.ticket ? this.flow.planning.resolve(this.ticket) : null,
  );

  constructor() {
    this.origin.set(linkedModelOffset(this.params?.queryParamMap, this.models.revision(), 'node'));
    const intent = this.planned();
    if (intent?.item.operation === 'Add target workflow') {
      this.newWorkflow();
      const draft = this.edit();
      if (!draft) return;
      const ids = new Set(this.rules().map((rule) => rule.identifier));
      this.edit.set({
        ...draft,
        description: intent.item.proposal,
        businessRuleIds: intent.plan.selected
          .filter((link) => link.category === 'Business rule' && ids.has(link.id))
          .map((link) => link.id),
      });
      this.rationale.set(intent.item.rationale);
    }
  }

  protected chooseWorkflow(offset: number): void {
    this.origin.set(offset);
    this.selectedKey.set(null);
  }

  protected newWorkflow(): void {
    if (!this.flow.canStart() || this.edit()) return;
    this.spentIds.clear();
    const id = this.allocate('WF-');
    this.editingRevision.set(this.models.revision());
    this.edit.set({
      id,
      name: '',
      description: '',
      businessRuleIds: [],
      nodes: [],
      transitions: [],
    });
    this.selectedKey.set(null);
  }

  protected discard(): void {
    this.flow.cancel();
    this.edit.set(null);
    this.editingRevision.set(null);
    this.validation.set(null);
    this.selectedKey.set(null);
    this.rationale.set('');
  }

  protected changeDetails(field: 'name' | 'description', value: string): void {
    this.update((draft) => ({ ...draft, [field]: value }));
  }

  protected setRationale(value: string): void {
    if (!this.editable()) return;
    this.rationale.set(value);
    this.resetReview();
  }

  protected associateRule(id: string, selected: boolean): void {
    this.update((draft) => ({
      ...draft,
      businessRuleIds: selected
        ? [...new Set([...draft.businessRuleIds, id])]
        : draft.businessRuleIds.filter((rule) => rule !== id),
    }));
  }

  protected addNode(kind: string): void {
    if (!this.editable() || !isWorkflowKind(kind)) return;
    const current = this.edit()!;
    const id = this.allocate(current.id + '-N');
    this.update((draft) => ({
      ...draft,
      nodes: [...draft.nodes, { id, kind, name: this.status(kind), description: '' }],
    }));
    this.selectedKey.set(id);
  }

  protected editNode(
    id: string,
    patch: Partial<Pick<WorkflowNode, 'name' | 'description' | 'kind'>>,
  ): void {
    this.update((draft) => ({
      ...draft,
      nodes: draft.nodes.map((node) => (node.id === id ? { ...node, ...patch } : node)),
    }));
  }

  protected changeNodeKind(id: string, value: string): void {
    if (isWorkflowKind(value)) this.editNode(id, { kind: value });
  }

  protected connect(from: string, to: string, condition: string): void {
    if (!this.editable()) return;
    const current = this.edit()!;
    if (!current.nodes.some(({ id }) => id === from) || !current.nodes.some(({ id }) => id === to))
      return;
    const id = this.allocate(current.id + '-T');
    this.update((draft) => ({
      ...draft,
      transitions: [...draft.transitions, { id, from, to, condition }],
    }));
    this.selectedKey.set(id);
  }

  protected editTransition(id: string, patch: Partial<Omit<WorkflowTransition, 'id'>>): void {
    this.update((draft) => ({
      ...draft,
      transitions: draft.transitions.map((transition) =>
        transition.id === id ? { ...transition, ...patch } : transition,
      ),
    }));
  }

  protected remove(id: string): void {
    this.update((draft) => ({
      ...draft,
      nodes: draft.nodes.filter((node) => node.id !== id),
      transitions: draft.transitions.filter(
        (edge) => edge.id !== id && edge.from !== id && edge.to !== id,
      ),
    }));
    this.selectedKey.set(null);
  }

  protected validate(): void {
    const draft = this.edit();
    if (!draft || !this.editable()) return;
    const issues = validateTargetWorkflow(
      draft,
      new Set(this.index()?.elements.map(({ identifier }) => identifier)),
      new Set(this.rules().map(({ identifier }) => identifier)),
    );
    if (!this.rationale().trim()) issues.push('Enter a rationale for the target workflow.');
    this.validation.set(issues);
  }

  protected analyze(): void {
    const workflow = this.edit();
    if (!workflow || !this.editable() || this.validation()?.length !== 0) return;
    if (this.flow.startWorkflow({ workflow, rationale: this.rationale() }, this.ticket))
      this.flow.analyze();
  }

  protected adopt(): void {
    const id = this.edit()?.id;
    if (!this.flow.adopt()) return;
    this.discard();
    const adopted = this.workflows().find((item) => item.id === id);
    this.origin.set(adopted?.node.offset ?? null);
  }

  protected save(): void {
    void this.flow.projects.save(requestProjectDownload);
  }

  protected link(element: ModelElement) {
    return {
      revision: this.models.revision(),
      node: element.node.offset,
      element: element.identityOffset,
    };
  }

  protected endpoint(id: string): string {
    return (
      this.diagram().nodes.find((item) => item.id === id)?.name ?? (id || 'Unspecified endpoint')
    );
  }

  protected declaredClassification = workflowText;

  protected remainingProperties(source: JsonNode) {
    const model = this.models.model();
    const shown = [
      'id',
      'originalId',
      'name',
      'label',
      'kind',
      'description',
      'classification',
      'from',
      'to',
      'condition',
      'evidence',
    ];
    return model
      ? [...entries(source)]
          .filter(({ key }) => !shown.includes(String(key)))
          .map(({ key, node }) => ({ key, offset: node.offset, value: valueLabel(model, node) }))
      : [];
  }

  private allocate(prefix: string): string {
    const id = nextWorkflowId(
      prefix,
      new Set([
        ...this.spentIds,
        ...(this.index()?.elements.map(({ identifier }) => identifier) ?? []),
      ]),
    );
    this.spentIds.add(id);
    return id;
  }

  private update(transform: (draft: TargetWorkflow) => TargetWorkflow): void {
    if (!this.editable()) return;
    this.edit.update((draft) => transform(draft!));
    this.resetReview();
  }

  private resetReview(): void {
    this.validation.set(null);
    this.flow.cancel();
  }
}
