import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { ModelElement } from '../../../core/model/element-index';
import { linkedModelOffset } from '../../../core/model/model-link';
import { readableStatus } from '../../../core/model/model-presentation';
import { ModelStore } from '../../../core/model/model-store';
import { SemanticModel } from '../../../core/model/semantic-model';
import { DependencyCanvas, graphNodeId } from '../dependency-canvas';
import { projectDependencies } from '../dependency-graph-data';
import { DependencyViews } from '../dependency-views';
import { analyzeChange } from './change-impact-engine';
import {
  changeTypes,
  createProposal,
  initialDraft,
  proposalProperties,
  type ProposalDraft,
} from './change-proposal';

const resultViews = ['Overview', 'Related Elements', 'Impact Graph', 'Verification'] as const;

@Component({
  selector: 'studio-change-impact',
  imports: [RouterLink, NgTemplateOutlet, DependencyViews, DependencyCanvas],
  templateUrl: './change-impact.html',
  styleUrl: './change-impact.scss',
})
export class ChangeImpact {
  protected readonly store = inject(ModelStore);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly index = inject(SemanticModel).index;
  private readonly projection = computed(() => {
    const index = this.index();
    return index ? projectDependencies(index) : null;
  });

  protected readonly selection = linkedSignal(() =>
    linkedModelOffset(this.params, this.store.revision(), 'element'),
  );
  protected readonly draft = linkedSignal(() => {
    this.store.revision();
    return initialDraft;
  });
  private readonly analysis = linkedSignal(() => {
    this.store.revision();
    return null as ReturnType<typeof analyzeChange> | null;
  });
  protected readonly result = this.analysis.asReadonly();
  protected readonly error = linkedSignal(() => {
    this.store.revision();
    return '';
  });
  protected readonly query = linkedSignal(() => {
    this.store.revision();
    return '';
  });
  protected readonly relatedQuery = signal('');
  protected readonly classification = signal('');
  protected readonly resultView = signal<(typeof resultViews)[number]>('Overview');
  protected readonly graphSelection = signal('');
  protected readonly types = changeTypes;
  protected readonly views = resultViews;
  protected readonly readableStatus = readableStatus;
  protected readonly graphNodeId = graphNodeId;
  protected readonly colors: ReadonlyMap<string, string> = new Map();

  protected readonly element = computed(() =>
    this.projection()?.elements.get(this.selection() ?? -1),
  );
  protected readonly linkParams = computed(() => {
    const target = this.element();
    return target ? this.paramsFor(target) : null;
  });
  protected readonly matching = computed(() => {
    const query = this.query().trim().toLowerCase();
    return (
      this.index()?.elements.filter(
        (element) =>
          element.identifier.toLowerCase().includes(query) ||
          element.name?.toLowerCase().includes(query),
      ) ?? []
    );
  });
  protected readonly choices = computed(() => {
    const first = this.matching().slice(0, 40);
    const selected = this.element();
    return selected && !first.includes(selected) ? [selected, ...first] : first;
  });
  protected readonly properties = computed(() => {
    const model = this.store.model();
    const element = this.element();
    return model && element ? proposalProperties(model, element) : [];
  });
  protected readonly property = computed(() =>
    this.properties().find((item) => item.offset === this.draft().propertyOffset),
  );
  protected readonly related = computed(() => {
    const query = this.relatedQuery().trim().toLowerCase();
    const classification = this.classification();
    return (
      this.result()?.related.filter(
        (candidate) =>
          (!classification || classification === candidate.classification) &&
          [
            candidate.element.identifier,
            candidate.element.name,
            candidate.element.category,
            candidate.element.context,
          ].some((value) => value?.toLowerCase().includes(query)),
      ) ?? []
    );
  });
  protected readonly graphNode = computed(() =>
    this.result()?.graph.nodes.find(
      (element) => graphNodeId(element.identityOffset) === this.graphSelection(),
    ),
  );
  protected readonly graphEdge = computed(() =>
    this.result()?.graph.edges.find((edge) => edge.id === this.graphSelection()),
  );
  protected readonly annotations = computed(() => {
    const result = this.result();
    const classes = new Map<string, string>();
    if (!result) return classes;
    for (const candidate of result.related) {
      classes.set(
        graphNodeId(candidate.element.identityOffset),
        'impact-' + candidate.classification,
      );
    }
    for (const offset of result.integrityNodes) {
      const key = graphNodeId(offset);
      classes.set(key, ((classes.get(key) ?? '') + ' impact-integrity').trim());
    }
    for (const key of result.integrityEdges) classes.set(key, 'impact-integrity');
    return classes;
  });

  protected choose(value: string): void {
    this.selection.set(value ? Number(value) : null);
    this.update({ propertyOffset: null });
  }

  protected selectType(value: string): void {
    const type = changeTypes.find((type) => type.id === value);
    if (type) this.update({ type: type.id, proposedValue: '', propertyOffset: null });
  }

  protected update(changes: Partial<ProposalDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
    this.error.set('');
    this.analysis.set(null);
  }

  protected analyze(event: Event): void {
    event.preventDefault();
    const model = this.store.model();
    const element = this.element();
    const index = this.index();
    const projection = this.projection();
    if (!model || !element || !index || !projection) {
      this.error.set('Select a model element to analyze.');
      return;
    }
    const result = createProposal(model, element, this.draft());
    if ('error' in result) {
      this.error.set(result.error);
      return;
    }
    this.error.set('');
    this.relatedQuery.set('');
    this.classification.set('');
    this.resultView.set('Overview');
    this.graphSelection.set(graphNodeId(element.identityOffset));
    this.analysis.set(analyzeChange(index, projection, result.proposal));
  }

  protected reset(): void {
    this.selection.set(null);
    this.query.set('');
    this.draft.set(initialDraft);
    this.analysis.set(null);
    this.error.set('');
  }

  protected paramsFor(element: ModelElement) {
    return { revision: this.store.revision(), element: element.identityOffset };
  }

  protected modelParams(element: ModelElement) {
    return { ...this.paramsFor(element), node: element.node.offset };
  }

  protected referenceParams(offset: number) {
    return { revision: this.store.revision(), node: offset };
  }
}
