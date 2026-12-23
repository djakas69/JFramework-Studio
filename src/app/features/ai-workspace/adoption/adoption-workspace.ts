import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { adoptionLimitations } from '../../../core/ai-workspace/adoption/adoption-export';
import { AdoptionStore } from '../../../core/ai-workspace/adoption/adoption-store';
import { isObject, strings } from '../../../core/ai-workspace/artifact-json';
import {
  differenceKinds,
  type Difference,
} from '../../../core/ai-workspace/reconciliation-review/model-comparison';
import { rawValue } from '../../../core/model/json-model';
import { ArtifactInput } from '../../../shared/artifact-input';

const tabs = [
  'Input',
  'Overview',
  'Adoption Comparison',
  'Outstanding Issues',
  'Provenance',
  'Review and Adopt',
  'Export',
] as const;
const pageSize = 80;

@Component({
  selector: 'studio-adoption-workspace',
  imports: [RouterLink, ArtifactInput],
  templateUrl: './adoption-workspace.html',
  styleUrl: './adoption-workspace.scss',
})
export class AdoptionWorkspace {
  protected readonly store = inject(AdoptionStore);
  protected readonly tabs = tabs;
  protected readonly tab = signal<(typeof tabs)[number]>('Input');
  protected readonly status = signal('');
  protected readonly kinds = differenceKinds;
  protected readonly limitations = adoptionLimitations;
  protected readonly rawValue = rawValue;
  protected readonly query = signal('');
  protected readonly section = signal('');
  protected readonly kind = signal('');
  protected readonly shown = signal(pageSize);
  protected readonly sections = computed(() =>
    [
      ...new Set(this.store.proposal()?.comparison?.records.map((item) => item.section) ?? []),
    ].sort(),
  );
  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    return (this.store.proposal()?.comparison?.records ?? []).filter(
      (item) =>
        (!this.kind() || item.kind === this.kind()) &&
        (!this.section() || item.section === this.section()) &&
        (!query ||
          [item.identifier, item.before, item.after, item.section].some((value) =>
            value?.toLowerCase().includes(query),
          )),
    );
  });
  protected readonly selected = linkedSignal<readonly Difference[], Difference | null>({
    source: this.filtered,
    computation: (rows, previous) =>
      previous?.value && rows.includes(previous.value) ? previous.value : null,
  });
  protected readonly incomingCounts = computed(() => {
    const input = this.store.context();
    if (!input) return [];
    const originals = input.request.intent.context;
    return [
      ['Operative decisions', input.analysis.reviewed.length],
      [
        'Accepted operative decisions',
        input.analysis.reviewed.filter(
          ({ decision }) => input.decisionAssessments[decision.id]?.status === 'Accepted',
        ).length,
      ],
      [
        'Added structural changes',
        input.analysis.comparison.changes.filter((change) => change.kind === 'Added').length,
      ],
      [
        'Modified structural changes',
        input.analysis.comparison.changes.filter((change) => change.kind === 'Modified').length,
      ],
      [
        'Removed structural changes',
        input.analysis.comparison.changes.filter((change) => change.kind === 'Removed').length,
      ],
      ['Original trace records', originals.traces.length],
      ['Reconciliation trace records', input.response.traces.length],
      ['Unresolved questions', input.response.questions.length],
      ['Agent-reported conflicts', input.response.conflicts.length],
      [
        'Original Open evidence requests',
        originals.evidenceRequests.filter((item) => item.status === 'Open').length,
      ],
      [
        'Original Deferred evidence requests',
        originals.evidenceRequests.filter((item) => item.status === 'Deferred').length,
      ],
      [
        'Original verification scenarios',
        input.analysis.scenarios.filter((item) => item.beforeLocation !== null).length,
      ],
      [
        'Added verification scenarios',
        input.analysis.scenarios.filter((item) => item.kind === 'Added').length,
      ],
    ] as const;
  });
  protected readonly displayLimitations = computed(() => {
    const input = this.store.context();
    if (!input) return adoptionLimitations;
    return [
      ...new Set(
        [
          input.request.intent.context.knownLimitations,
          input.request.intent.artifact.data['knownLimitations'],
          input.request.artifact.data['limitations'],
          input.response.limitations,
          input.artifact.data['knownLimitations'],
          adoptionLimitations,
        ].flatMap((items) => (strings(items) ? items : [])),
      ),
    ];
  });
  protected readonly recordedProvenance = computed(() => {
    const record = this.store.models.activeAdoption();
    const request = record?.originalRequest.data;
    const intent = record?.reconciliation.intent.artifact.data;
    const review = isObject(intent) ? intent['candidateReview'] : undefined;
    if (!record || !isObject(request) || !isObject(intent) || !isObject(review)) return [];
    const identity = (value: unknown, key: string) =>
      isObject(value) ? String(value[key] ?? '') : '';
    return [
      ['Generation request', identity(review['requestIdentity'], 'requestId')],
      [
        'Generation request SHA-256 · declared',
        identity(review['requestIdentity'], 'originalBytesSha256'),
      ],
      [
        'Generation response SHA-256 · declared',
        identity(review['responseIdentity'], 'originalBytesSha256'),
      ],
      [
        'Candidate Review SHA-256 · declared',
        identity(intent['candidateReviewIdentity'], 'originalBytesSha256'),
      ],
      ['Developer Intent Package', String(intent['packageId'])],
      ['Developer Intent SHA-256 · declared', record.reconciliation.declaredIntentSha256],
      ...(record.reconciliation.evolution
        ? [
            ['Evolution base revision', 'R' + record.reconciliation.evolution.base.revisionId],
            ['Evolution base adoption', record.reconciliation.evolution.base.adoptionId],
          ]
        : []),
      ['Reconciliation request and response association', String(request['requestId'])],
      [
        'Verified Reconciliation Request SHA-256',
        identity(record.review.data['requestIdentity'], 'originalBytesSha256'),
      ],
      [
        'Verified Reconciliation Response SHA-256',
        identity(record.review.data['responseIdentity'], 'originalBytesSha256'),
      ],
      ['Reconciliation Review Package', record.reviewPackageId],
      ['Adoption identity', record.id],
    ] as const;
  });
  protected readonly recordedDecisions = computed(() => {
    const decisions = this.store.models.activeAdoption()?.review.data['decisionReviews'];
    return Array.isArray(decisions)
      ? decisions.flatMap((item) =>
          isObject(item)
            ? [
                {
                  id: String(item['decisionId']),
                  revision: Number(item['revision']),
                  status: String(item['status']),
                },
              ]
            : [],
        )
      : [];
  });

  protected open(tab: (typeof tabs)[number]): void {
    this.tab.set(tab);
    this.status.set('');
  }

  protected filter(field: 'query' | 'section' | 'kind', value: string): void {
    this[field].set(value);
    this.shown.set(pageSize);
  }

  protected async prepare(): Promise<void> {
    this.status.set(
      (await this.store.prepare())
        ? 'Adoption proposal prepared for review.'
        : 'The proposal could not be prepared. Check eligibility and the active working model.',
    );
  }

  protected adopt(): void {
    this.status.set(
      this.store.adopt()
        ? `Candidate adopted as working revision R${this.store.models.activeId()}.`
        : 'Adoption was blocked. Review the current inputs and prepare a new proposal.',
    );
  }

  protected prepareExport(): void {
    try {
      this.status.set(
        this.store.prepareExport()
          ? 'Exact adoption exports prepared.'
          : 'An active adopted working revision is required.',
      );
    } catch {
      this.status.set('The adoption exports could not be prepared.');
    }
  }

  protected download(kind: 'model' | 'package'): void {
    const download = this.store.approvedDownloads()?.[kind];
    if (!download) return;
    let url: string | undefined;
    const link = document.createElement('a');
    try {
      url = URL.createObjectURL(download.blob);
      link.href = url;
      link.download = download.filename;
      document.body.append(link);
      link.click();
      if (kind === 'package') this.store.models.markExportRequested(this.store.models.revision());
      this.status.set('Download requested for ' + download.filename + '.');
    } catch {
      this.status.set('The browser could not start the download.');
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }
}
