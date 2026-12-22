import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { lineText } from '../../../core/analysis/analysis-document';
import { resolveCandidateLocation } from '../../../core/ai-workspace/candidate-review/candidate-inspection';
import type { EvidenceReference } from '../../../core/ai-workspace/candidate-review/embedded-evidence';
import {
  differenceKinds,
  type Difference,
} from '../../../core/ai-workspace/reconciliation-review/model-comparison';
import { ReconciliationReviewStore } from '../../../core/ai-workspace/reconciliation-review/reconciliation-review-store';
import {
  assessmentStatuses,
  reviewLimitations,
} from '../../../core/ai-workspace/reconciliation-review/review-export';
import { rawValue } from '../../../core/model/json-model';
import { ArtifactInput } from '../../../shared/artifact-input';

const tabs = [
  'Input',
  'Overview',
  'Model Comparison',
  'Decision Reconciliation',
  'Change Traceability',
  'Unresolved Issues',
  'Functional Verification',
  'Review and Export',
] as const;
const pageSize = 80;

function uniqueLimitations(...sources: readonly (readonly string[])[]): string[] {
  return [...new Set(sources.flat())];
}

@Component({
  selector: 'studio-reconciliation-review',
  imports: [RouterLink, ArtifactInput],
  templateUrl: './reconciliation-review.html',
  styleUrl: './reconciliation-review.scss',
})
export class ReconciliationReview {
  protected readonly store = inject(ReconciliationReviewStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly tabs = tabs;
  protected readonly tab = signal<(typeof tabs)[number]>('Input');
  protected readonly message = signal('');
  protected readonly kinds = differenceKinds;
  protected readonly statuses = assessmentStatuses;
  protected readonly unresolvedLimitations = computed(() =>
    uniqueLimitations(
      this.store.request()?.intent.context.knownLimitations ?? [],
      this.store.response()?.limitations ?? [],
    ),
  );
  protected readonly exportLimitations = computed(() =>
    uniqueLimitations(reviewLimitations, this.store.response()?.limitations ?? []),
  );
  protected readonly pageSize = pageSize;
  protected readonly rawValue = rawValue;
  protected readonly query = signal('');
  protected readonly kind = signal('');
  protected readonly section = signal('');
  protected readonly shown = signal(80);
  protected readonly active = linkedSignal(() => {
    this.store.analysis();
    return null as Difference | null;
  });
  protected readonly traceIndex = linkedSignal(() => {
    this.store.analysis();
    return 0;
  });
  protected readonly evidenceReference = linkedSignal(() => {
    this.store.analysis();
    return null as EvidenceReference | null;
  });
  protected readonly evidence = computed(() => {
    const reference = this.evidenceReference();
    return reference
      ? this.store.request()?.intent.context.resolveEvidence(reference).evidence
      : null;
  });
  protected readonly evidenceOffset = linkedSignal(() => {
    this.evidence();
    return 0;
  });
  protected readonly evidenceLines = computed(() => {
    const item = this.evidence();
    if (!item) return [];
    const start = item.range.start + this.evidenceOffset();
    return Array.from({ length: Math.min(pageSize, item.range.end - start + 1) }, (_, index) => {
      const number = start + index;
      return {
        number,
        text: lineText(item.block.text, item.starts, number - item.block.startLine + 1),
      };
    });
  });
  protected readonly locations = computed(() =>
    [
      ...new Set(this.store.analysis()?.comparison.records.map((item) => item.section) ?? []),
    ].sort(),
  );
  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    return (this.store.analysis()?.comparison.records ?? []).filter(
      (item) =>
        (!this.kind() || item.kind === this.kind()) &&
        (!this.section() || item.section === this.section()) &&
        (!query ||
          [item.identifier, item.before, item.after, item.section].some((value) =>
            value?.toLowerCase().includes(query),
          )),
    );
  });
  protected readonly counts = computed(() => {
    const data = this.store.analysis();
    if (!data) return [];
    return [
      ...differenceKinds.map((kind) => ({
        label: kind + (kind === 'Unchanged' ? ' value records' : ' structural changes'),
        count: (kind === 'Unchanged' ? data.comparison.records : data.comparison.changes).filter(
          (item) => item.kind === kind && !item.elementSummary,
        ).length,
      })),
      { label: 'Trace records', count: data.traceChanges.length },
      {
        label: 'Original trace records',
        count: this.store.request()?.intent.context.traces.length ?? 0,
      },
      { label: 'Untraced changes', count: data.uncovered.length },
      { label: 'Operative decisions', count: data.reviewed.length },
      {
        label: 'Original verification scenarios',
        count: data.scenarios.filter((item) => item.beforeLocation !== null).length,
      },
      {
        label: 'Added verification scenarios',
        count: data.scenarios.filter((item) => item.kind === 'Added').length,
      },
      {
        label: 'Blocking findings',
        count: data.findings.filter((item) => item.severity === 'error').length,
      },
    ];
  });
  protected readonly activeTrace = computed(() =>
    this.store.pair() === 'matched' ? this.store.response()?.traces[this.traceIndex()] : null,
  );
  protected readonly verificationReviewed = computed(
    () =>
      this.store
        .analysis()
        ?.scenarios.filter(
          (item) => this.store.assessment('verification', item.reviewKey).status !== 'Not reviewed',
        ).length ?? 0,
  );

  protected open(tab: (typeof tabs)[number]): void {
    this.tab.set(tab);
    this.message.set('');
  }

  protected filterComparison(filter: 'query' | 'section' | 'kind', value: string): void {
    if (this[filter]() === value) return;
    this[filter].set(value);
    this.shown.set(80);
    const active = this.active();
    if (active && !this.filtered().includes(active)) this.active.set(null);
  }

  protected inspectDecision(id: string): void {
    this.open('Decision Reconciliation');
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#' + CSS.escape(id))?.focus(),
      { injector: this.injector },
    );
  }

  protected inspectChange(index: number): void {
    const row = this.store.analysis()?.comparison.changes[index];
    if (!row) return;
    this.active.set(row);
    this.open('Model Comparison');
  }

  protected inspectLocation(side: 'before' | 'after', location: string): void {
    const candidate =
      side === 'before'
        ? this.store.request()?.intent.context.candidate
        : this.store.response()?.candidate;
    if (!candidate) return;
    const value = resolveCandidateLocation(candidate, location);
    if ('error' in value) return;
    this.active.set({
      kind: 'Unchanged',
      section: value.target.section,
      before: side === 'before' ? location : null,
      after: side === 'after' ? location : null,
      beforeNode: side === 'before' ? value.target.row.node : undefined,
      afterNode: side === 'after' ? value.target.row.node : undefined,
      identifier: value.target.identifiers[0],
    });
    this.open('Model Comparison');
  }

  protected showEvidence(reference: EvidenceReference): void {
    this.evidenceReference.set(reference);
    this.evidenceOffset.set(0);
  }

  protected page(direction: number): void {
    this.evidenceOffset.update((offset) => offset + direction * pageSize);
  }

  protected async prepare(): Promise<void> {
    this.message.set('');
    if (!(await this.store.prepare()))
      this.message.set('The review package could not be prepared.');
  }

  protected download(kind: 'candidate' | 'review'): void {
    const download = this.store.exportApproved()?.[kind];
    if (!download) return;
    const link = document.createElement('a');
    let url: string | undefined;
    try {
      url = URL.createObjectURL(download.blob);
      link.href = url;
      link.download = download.filename;
      document.body.append(link);
      link.click();
      this.message.set('Download requested for ' + download.filename + '.');
    } catch {
      this.message.set('The browser could not start the download.');
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }
}
