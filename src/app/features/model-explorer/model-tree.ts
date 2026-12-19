import { Component, computed, input, signal } from '@angular/core';
import { rawValue, valueLabel, type LoadedModel } from '../../core/model/json-model';
import { jsonPath, searchModel, walkModel, type JsonRow } from './model-inspection';

@Component({
  selector: 'studio-model-tree',
  templateUrl: './model-tree.html',
  styleUrl: './model-tree.scss',
})
export class ModelTree {
  readonly model = input.required<LoadedModel>();

  protected readonly query = signal('');
  protected readonly selected = signal<JsonRow | null>(null);
  private readonly expanded = signal<ReadonlySet<JsonRow> | null>(null);
  private readonly searchCollapsed = signal<ReadonlySet<JsonRow>>(new Set());

  private readonly rows = computed(() =>
    Array.from(walkModel({ key: '$', node: this.model().root })),
  );
  protected readonly active = computed(() => this.selected() ?? this.rows()[0]!);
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

  protected setQuery(query: string): void {
    this.query.set(query);
    this.searchCollapsed.set(new Set());
  }

  protected isExpanded(row: JsonRow): boolean {
    if (this.search()) return !this.searchCollapsed().has(row);
    return this.expanded()?.has(row) ?? row.depth === 0;
  }

  protected toggle(row: JsonRow): void {
    if (this.search()) {
      const collapsed = new Set(this.searchCollapsed());
      if (collapsed.has(row)) collapsed.delete(row);
      else collapsed.add(row);
      this.searchCollapsed.set(collapsed);
    } else {
      const expanded = new Set(this.expanded() ?? [this.rows()[0]!]);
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
