import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  filterElements,
  type ElementFilters,
  type ModelElement,
} from '../../core/model/element-index';
import { rawValue } from '../../core/model/json-model';
import { readableStatus } from '../../core/model/model-presentation';
import { ModelStore } from '../../core/model/model-store';
import { linkedModelOffset } from '../../core/model/model-link';
import { SemanticModel } from '../../core/model/semantic-model';
import type { SemanticIndex, ModelReference } from '../../core/model/semantic-index';
import { DependencyViews } from './dependency-views';

const emptyFilters: ElementFilters = {
  query: '',
  section: null,
  category: null,
  status: null,
  context: null,
};

@Component({
  selector: 'studio-reference-explorer',
  imports: [RouterLink, NgTemplateOutlet, DependencyViews],
  templateUrl: './reference-explorer.html',
  styleUrl: './reference-explorer.scss',
})
export class ReferenceExplorer {
  protected readonly index = inject(SemanticModel).index;
  protected readonly store = inject(ModelStore);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly filters = signal(emptyFilters);
  private readonly selection = signal<{
    index: SemanticIndex;
    offset: number;
  } | null>(null);
  private readonly detailHeading = viewChild<ElementRef<HTMLElement>>('detailHeading');

  protected readonly filtered = computed(() =>
    filterElements(this.index()?.elements ?? [], this.filters()),
  );
  protected readonly selected = computed(() => {
    const selection = this.selection();
    const elements = this.filtered();
    const offset =
      selection?.index === this.index()
        ? selection?.offset
        : linkedModelOffset(this.params, this.store.revision(), 'element');
    return elements.find((element) => element.identityOffset === offset) ?? elements[0];
  });
  protected readonly filterOptions = computed(() => {
    const elements = this.index()?.elements ?? [];
    const sorted = (values: string[]) =>
      Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
    return [
      {
        key: 'section',
        label: 'Section',
        options: sorted(elements.map((element) => element.section)),
      },
      {
        key: 'category',
        label: 'Category',
        options: sorted(elements.map((element) => element.category)),
      },
      {
        key: 'status',
        label: 'Status',
        options: sorted(
          elements.flatMap((element) => (element.status ? [element.status.value] : [])),
        ),
      },
      { key: 'context', label: 'Context', options: ['current', 'historical'] },
    ] as const;
  });
  protected readonly problems = computed(
    () =>
      this.index()?.references.filter(
        (reference) =>
          reference.resolution === 'unresolved' ||
          reference.resolution === 'ambiguous' ||
          (reference.resolution === 'unsupported' && reference.note !== undefined),
      ) ?? [],
  );
  protected readonly provenance = computed(
    () =>
      this.index()?.references.filter(
        (reference) =>
          reference.kind === 'evidence' ||
          reference.kind === 'artifact' ||
          reference.kind === 'lineage' ||
          reference.kind === 'external-resource',
      ) ?? [],
  );
  protected readonly rawValue = rawValue;
  protected readonly readableStatus = readableStatus;
  protected readonly identityLabels = {
    'repeated-current': 'Repeated current identifier',
    'repeated-historical': 'Repeated historical identifier',
    'historical-reuse': 'Identifier reused across current and historical contexts',
  };
  private readonly kindLabels = {
    semantic: 'Model reference',
    evidence: 'Source evidence',
    artifact: 'Artifact',
    lineage: 'Historical lineage',
    'external-resource': 'External resource',
    unclassified: 'Unclassified candidate',
  };

  protected setFilter<K extends keyof ElementFilters>(key: K, value: ElementFilters[K]): void {
    this.filters.update((filters) => ({ ...filters, [key]: value }));
  }

  protected clearFilters(): void {
    this.filters.set(emptyFilters);
  }

  protected select(element: ModelElement, focusDetail = false): void {
    const index = this.index();
    if (!index) return;
    if (!this.filtered().includes(element)) this.clearFilters();
    this.selection.set({ index, offset: element.identityOffset });
    if (focusDetail) this.detailHeading()?.nativeElement.focus();
  }

  protected kindLabel(reference: ModelReference): string {
    return this.kindLabels[reference.kind];
  }
}
