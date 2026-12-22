import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { elementLabels } from '../../core/model/element-index';
import { rawValue, valueLabel, type LoadedModel } from '../../core/model/json-model';
import { jsonPath, walkModel, type JsonRow } from '../../core/model/model-location';
import { searchModel } from './model-inspection';
import { ModelEvidenceLinks } from './model-evidence-links';

@Component({
  selector: 'studio-model-tree',
  imports: [RouterLink, ModelEvidenceLinks],
  templateUrl: './model-tree.html',
  styleUrl: './model-tree.scss',
})
export class ModelTree {
  readonly model = input.required<LoadedModel>();
  readonly initialOffset = input<number | null>(null);
  readonly initialIdentity = input<number | null>(null);
  readonly revision = input<number | null>(null);
  readonly isolated = input(false);
  readonly traceLinks = input<ReadonlyMap<number, readonly number[]>>();
  readonly reviewTrace = output<number>();
  readonly selectNode = output<number>();

  protected readonly query = signal('');
  protected readonly selected = signal<JsonRow | null>(null);
  private readonly expanded = signal<ReadonlySet<JsonRow> | null>(null);
  private readonly searchCollapsed = signal<ReadonlySet<JsonRow>>(new Set());

  private readonly rows = computed(() =>
    Array.from(walkModel({ key: '$', node: this.model().root })),
  );
  private readonly initial = computed(
    () => this.rows().find((row) => row.node.offset === this.initialOffset()) ?? this.rows()[0]!,
  );
  private readonly initialExpanded = computed(() => {
    const ancestors = new Set<JsonRow>([this.rows()[0]!]);
    for (let row = this.initial().parent; row; row = row.parent) ancestors.add(row);
    return ancestors;
  });
  protected readonly labels = computed(
    () =>
      new Map(
        this.rows().flatMap((row) => {
          if (row.node.type !== 'object') return [];
          const label = elementLabels(row.node)[0];
          return label ? [[row, label] as const] : [];
        }),
      ),
  );
  protected readonly active = computed(() => this.selected() ?? this.initial());
  protected readonly dependencyParams = computed(() => {
    const revision = this.revision();
    if (revision === null || this.isolated()) return null;
    const labels = elementLabels(this.active().node);
    const label =
      labels.find((option) => option.identityOffset === this.initialIdentity()) ?? labels[0];
    return label ? { revision, element: label.identityOffset } : null;
  });
  protected readonly path = computed(() => jsonPath(this.active()));
  protected readonly selectedJson = computed(() => rawValue(this.model(), this.active().node));
  protected readonly search = computed(() => {
    const query = this.query().trim();
    return query ? searchModel(this.model(), this.rows(), query) : null;
  });
  protected readonly visible = computed(() => {
    const search = this.search();
    const seen = new Set<JsonRow>();
    return this.rows().filter((row) => {
      if (search && !search.context.has(row)) return false;
      if (row.parent && (!seen.has(row.parent) || !this.isExpanded(row.parent))) return false;
      seen.add(row);
      return true;
    });
  });
  protected readonly json = valueLabel;

  protected select(row: JsonRow): void {
    this.selected.set(row);
    this.selectNode.emit(row.node.offset);
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    this.searchCollapsed.set(new Set());
  }

  protected isExpanded(row: JsonRow): boolean {
    if (this.search()) return !this.searchCollapsed().has(row);
    return (this.expanded() ?? this.initialExpanded()).has(row);
  }

  protected toggle(row: JsonRow): void {
    if (this.search()) {
      const collapsed = new Set(this.searchCollapsed());
      if (collapsed.has(row)) collapsed.delete(row);
      else collapsed.add(row);
      this.searchCollapsed.set(collapsed);
    } else {
      const expanded = new Set(this.expanded() ?? this.initialExpanded());
      if (expanded.has(row)) expanded.delete(row);
      else expanded.add(row);
      this.expanded.set(expanded);
    }
  }

  protected setAll(expand: boolean): void {
    if (this.search()) {
      this.searchCollapsed.set(expand ? new Set() : new Set([this.rows()[0]!]));
    } else {
      this.expanded.set(new Set(expand ? this.rows().filter((row) => row.childCount) : []));
    }
  }
}
