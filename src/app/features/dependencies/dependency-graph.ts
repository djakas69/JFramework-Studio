import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { ModelElement } from '../../core/model/element-index';
import { linkedModelOffset } from '../../core/model/model-link';
import { readableStatus } from '../../core/model/model-presentation';
import { ModelStore } from '../../core/model/model-store';
import { SemanticModel } from '../../core/model/semantic-model';
import { DependencyCanvas, graphNodeId } from './dependency-canvas';
import {
  defaultGraphOptions,
  focusDependencies,
  projectDependencies,
  type GraphOptions,
} from './dependency-graph-data';
import { DependencyViews } from './dependency-views';

const palette = [
  '#00756b',
  '#315d9b',
  '#9d3b68',
  '#866138',
  '#5c5095',
  '#a34725',
  '#397541',
  '#406783',
  '#8a417e',
  '#4b7421',
  '#9d3347',
  '#645b36',
  '#806391',
  '#246d77',
  '#9a5900',
  '#536872',
  '#535cb2',
];

interface ViewState {
  readonly focus: number | null;
  readonly expansions: readonly number[];
  readonly options: GraphOptions;
  readonly selection: string | null;
}

@Component({
  selector: 'studio-dependency-graph',
  imports: [DependencyViews, DependencyCanvas, RouterLink],
  templateUrl: './dependency-graph.html',
  styleUrl: './dependency-graph.scss',
})
export class DependencyGraph {
  protected readonly store = inject(ModelStore);
  private readonly index = inject(SemanticModel).index;
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly override = signal<{ revision: number; view: ViewState } | null>(null);
  protected readonly query = signal('');
  protected readonly projection = computed(() => {
    const index = this.index();
    return index ? projectDependencies(index) : null;
  });
  protected readonly view = computed<ViewState>(() => {
    const revision = this.store.revision();
    const override = this.override();
    if (override?.revision === revision) return override.view;
    return {
      focus: linkedModelOffset(this.params, revision, 'element'),
      expansions: [],
      options: defaultGraphOptions,
      selection: null,
    };
  });
  protected readonly focus = computed(() =>
    this.projection()?.elements.get(this.view().focus ?? -1),
  );
  private readonly options = computed(() => this.view().options);
  private readonly expansions = computed(() => this.view().expansions);
  protected readonly graph = computed(() => {
    const projection = this.projection();
    const focus = this.focus();
    return projection && focus
      ? focusDependencies(projection, focus.identityOffset, this.expansions(), this.options())
      : null;
  });
  protected readonly selectedEdge = computed(() =>
    this.graph()?.edges.find((edge) => edge.id === this.view().selection),
  );
  protected readonly selectedNode = computed(() => {
    if (this.selectedEdge()) return undefined;
    return (
      this.graph()?.nodes.find(
        (element) => graphNodeId(element.identityOffset) === this.view().selection,
      ) ?? this.focus()
    );
  });
  protected readonly selection = computed(
    () =>
      this.selectedEdge()?.id ??
      (this.selectedNode() ? graphNodeId(this.selectedNode()!.identityOffset) : null),
  );
  protected readonly linkParams = computed(() => {
    const element = this.selectedNode() ?? this.selectedEdge()?.source;
    return element ? { revision: this.store.revision(), element: element.identityOffset } : null;
  });

  protected readonly searchResults = computed(() => {
    const query = this.query().trim().toLowerCase();
    return (
      this.index()?.elements.filter(
        (element) =>
          element.identifier.toLowerCase().includes(query) ||
          element.name?.toLowerCase().includes(query),
      ) ?? []
    );
  });
  protected readonly searchLimit = 40;
  protected readonly searchChoices = computed(() => {
    const choices = this.searchResults().slice(0, this.searchLimit);
    const focus = this.focus();
    return focus && !choices.includes(focus) ? [focus, ...choices] : choices;
  });
  protected readonly filterOptions = computed(() => {
    const elements = this.index()?.elements ?? [];
    const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
    return [
      {
        key: 'category',
        label: 'Category',
        values: sorted(elements.map((element) => element.category)),
      },
      {
        key: 'section',
        label: 'Section',
        values: sorted(elements.map((element) => element.section)),
      },
      {
        key: 'status',
        label: 'Declared status',
        values: sorted(
          elements.flatMap((element) => (element.status ? [element.status.value] : [])),
        ),
      },
      { key: 'context', label: 'Context', values: ['current', 'historical'] },
      { key: 'property', label: 'Reference property', values: this.projection()?.properties ?? [] },
      { key: 'resolution', label: 'Resolution', values: ['resolved', 'unresolved', 'ambiguous'] },
    ] as const;
  });
  protected readonly colors = computed(
    () =>
      new Map(
        this.filterOptions()[0].values.map((category, index) => [
          category,
          palette[index % palette.length]!,
        ]),
      ),
  );
  protected readonly legend = computed(() =>
    [...new Set(this.graph()?.nodes.map((node) => node.category))].sort(),
  );
  protected readonly readableStatus = readableStatus;
  protected readonly graphNodeId = graphNodeId;

  protected setOption<K extends keyof GraphOptions>(key: K, value: GraphOptions[K]): void {
    this.updateView({ options: { ...this.view().options, [key]: value } });
  }

  protected setFilter(
    key: 'category' | 'section' | 'status' | 'context' | 'property' | 'resolution',
    value: string | null,
  ): void {
    if (key === 'resolution') {
      if (value === null || value === 'resolved' || value === 'unresolved' || value === 'ambiguous')
        this.setOption(key, value);
    } else this.setOption(key, value);
  }

  protected chooseFocus(offset: number): void {
    if (this.projection()?.elements.has(offset))
      this.updateView({ focus: offset, expansions: [], selection: null });
  }

  protected setDirection(value: string): void {
    if (value === 'incoming' || value === 'outgoing' || value === 'both')
      this.setOption('direction', value);
  }

  protected setLimit(key: 'depth' | 'maxNodes' | 'maxEdges', value: string): void {
    const options = { depth: [1, 2, 3, 4, 5], maxNodes: [15, 40, 80], maxEdges: [30, 80, 160] };
    const number = Number(value);
    if (options[key].includes(number)) this.setOption(key, number);
  }

  protected pick(id: string): void {
    this.updateView({ selection: id });
  }

  protected expand(element: ModelElement): void {
    if (element === this.focus() || this.view().expansions.includes(element.identityOffset)) return;
    this.updateView({ expansions: [...this.view().expansions, element.identityOffset] });
  }

  protected resetGraph(): void {
    this.query.set('');
    this.updateView({ focus: null, expansions: [], options: defaultGraphOptions, selection: null });
  }

  private updateView(changes: Partial<ViewState>): void {
    this.override.set({ revision: this.store.revision(), view: { ...this.view(), ...changes } });
  }
}
