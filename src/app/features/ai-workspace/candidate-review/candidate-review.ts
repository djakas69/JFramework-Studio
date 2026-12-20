import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { lineText } from '../../../core/analysis/analysis-document';
import { generationPrinciples } from '../../../core/ai-workspace/model-generation-request';
import {
  evidenceRequestStatuses,
  reviewLimitations,
  traceStatuses,
} from '../../../core/ai-workspace/candidate-review/candidate-review-export';
import { CandidateReviewStore } from '../../../core/ai-workspace/candidate-review/candidate-review-store';
import { elementLabels } from '../../../core/model/element-index';
import { rawValue } from '../../../core/model/json-model';
import { modelStatistics } from '../../model-explorer/model-inspection';
import { ModelTree } from '../../model-explorer/model-tree';

const tabs = [
  'Input',
  'Overview',
  'Candidate Model',
  'Evidence Traceability',
  'Open Questions',
  'Evidence Requests',
  'Review and Export',
] as const;
const questionViews = [
  { label: 'Interpretations and uncertainties', key: 'interpretationsAndUncertainties' },
  { label: 'Open questions', key: 'openQuestions' },
  { label: 'Known limitations', key: 'knownLimitations' },
] as const;
const pageSize = 80;
const tracePageSize = 60;

@Component({
  selector: 'studio-candidate-review',
  imports: [RouterLink, ModelTree],
  templateUrl: './candidate-review.html',
  styleUrl: './candidate-review.scss',
})
export class CandidateReview {
  protected readonly store = inject(CandidateReviewStore);
  protected readonly tabs = tabs;
  protected readonly tab = signal<(typeof tabs)[number]>('Input');
  protected readonly modelView = signal<'Tree' | 'Raw JSON'>('Tree');
  protected readonly offset = signal<number | null>(null);
  protected readonly status = signal('');
  protected readonly questionViews = questionViews;
  protected readonly questionView = signal<(typeof questionViews)[number]>(questionViews[0]);
  protected readonly principles = generationPrinciples;
  protected readonly limitations = reviewLimitations;
  protected readonly traceStatuses = traceStatuses;
  protected readonly evidenceRequestStatuses = evidenceRequestStatuses;
  protected readonly rawValue = rawValue;
  protected readonly candidate = computed(() => this.store.response()?.candidate);
  protected readonly statistics = computed(() => {
    const candidate = this.candidate();
    return candidate ? modelStatistics(candidate.model) : null;
  });
  protected readonly query = signal('');
  protected readonly sectionFilter = signal('');
  protected readonly validationFilter = signal('');
  protected readonly reviewFilter = signal('');
  protected readonly tracePageSize = tracePageSize;
  protected readonly pageSize = pageSize;
  protected readonly previousPage = (page: number) => page - 1;
  protected readonly nextPage = (page: number) => page + 1;
  protected readonly tracePage = linkedSignal(() => {
    this.filteredTraces();
    return 0;
  });
  protected readonly selectedTraceIndex = linkedSignal(() => {
    this.store.response();
    this.store.request();
    return null as number | null;
  });
  protected readonly filteredTraces = computed(() => {
    const query = this.query().trim().toLowerCase();
    const section = this.sectionFilter();
    const validation = this.validationFilter();
    const review = this.reviewFilter();
    return this.store
      .traces()
      .filter(
        (trace) =>
          (!section || trace.target?.section === section) &&
          (!validation || trace.status === validation) &&
          (!review || this.store.traceReview(trace.index).status === review) &&
          (!query ||
            [
              trace.modelLocation,
              trace.target?.pointer,
              trace.evidenceId,
              trace.target?.section,
              ...(trace.target?.identifiers ?? []),
            ].some((value) => value?.toLowerCase().includes(query))),
      );
  });
  protected readonly visibleTraces = computed(() =>
    this.filteredTraces().slice(
      this.tracePage() * tracePageSize,
      (this.tracePage() + 1) * tracePageSize,
    ),
  );
  protected readonly sections = computed(() =>
    [
      ...new Set(
        this.store.traces().flatMap((trace) => (trace.target ? [trace.target.section] : [])),
      ),
    ].sort(),
  );
  protected readonly selectedTrace = computed(() => {
    const index = this.selectedTraceIndex();
    return index === null ? this.filteredTraces()[0] : this.store.traces()[index];
  });
  protected readonly lineOffset = linkedSignal(() => {
    this.selectedTrace()?.evidence;
    return 0;
  });
  protected readonly lines = computed(() => {
    const item = this.selectedTrace()?.evidence;
    if (!item) return [];
    const start = item.range.start + this.lineOffset();
    return Array.from({ length: Math.min(pageSize, item.range.end - start + 1) }, (_, index) => {
      const number = start + index;
      return {
        number,
        text: lineText(item.block.text, item.starts, number - item.block.startLine + 1),
      };
    });
  });
  protected readonly traceLinks = computed(() => {
    const links = new Map<number, number[]>();
    for (const trace of this.store.traces()) {
      if (!trace.target) continue;
      const row = trace.target.row;
      let parent = row.parent;
      while (parent && !elementLabels(parent.node).length) parent = parent.parent;
      for (const offset of new Set([
        row.node.offset,
        elementLabels(row.node).length ? null : parent?.node.offset,
      ])) {
        if (typeof offset !== 'number') continue;
        const indices = links.get(offset) ?? [];
        indices.push(trace.index);
        links.set(offset, indices);
      }
    }
    return links;
  });
  protected readonly metrics = computed(() => {
    const response = this.store.response();
    const traces = this.store.traces();
    if (!response) return [];
    const count = (status: (typeof traceStatuses)[number]) =>
      traces.filter((trace) => this.store.traceReview(trace.index).status === status).length;
    return [
      ['Candidate model root sections', this.statistics()?.sections.length ?? 0],
      ['Recognized model element identities', response.candidate?.semantic.summary.elements ?? 0],
      ['Evidence trace records', traces.length],
      ['Valid evidence trace records', traces.filter((trace) => trace.status === 'valid').length],
      [
        'Invalid evidence trace records',
        traces.filter((trace) => trace.status === 'invalid').length,
      ],
      [
        'Awaiting a matching request',
        traces.filter((trace) => trace.status === 'awaiting-request').length,
      ],
      ['Unreviewed evidence records', count('Not reviewed')],
      ['Supported manual reviews', count('Supported')],
      ['Questionable manual reviews', count('Questionable')],
      ['Not supported manual reviews', count('Not supported')],
      ['Interpretations and uncertainties', response.interpretationsAndUncertainties.length],
      ['Open questions', response.openQuestions.length],
      ['Additional evidence requests', response.additionalEvidenceRequests.length],
      ['Known limitations', response.knownLimitations.length],
      [
        'Blocking response contract findings',
        response.findings.filter((item) => item.severity === 'error').length,
      ],
      [
        'Blocking findings',
        this.store.findings().filter((item) => item.severity === 'error').length,
      ],
    ] as const;
  });
  protected readonly sourceLabels = {
    unavailable: 'Embedded evidence only. No original Analysis report is open.',
    'different-report': 'Embedded evidence only. The open report has a different identity.',
    'content-mismatch':
      'The report matches the declared identity, but the embedded evidence text differs.',
    verified:
      'Source verified against the open report. Embedded content matches the original text.',
  } as const;

  protected open(tab: (typeof tabs)[number]): void {
    this.tab.set(tab);
    this.status.set('');
  }

  protected selectFile(input: HTMLInputElement, kind: 'request' | 'response'): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.resetSelection();
    if (kind === 'request') void this.store.importRequest(file);
    else void this.store.importResponse(file);
  }

  protected close(kind: 'request' | 'response'): void {
    this.resetSelection();
    if (kind === 'request') this.store.closeRequest();
    else this.store.closeResponse();
  }

  protected useSession(): void {
    this.resetSelection();
    void this.store.useApprovedRequest();
  }

  protected showTrace(index: number): void {
    this.selectedTraceIndex.set(index);
    this.lineOffset.set(0);
    this.open('Evidence Traceability');
  }

  protected showCandidate(offset: number): void {
    this.offset.set(offset);
    this.modelView.set('Tree');
    this.open('Candidate Model');
  }

  protected resetTraceSelection(): void {
    this.selectedTraceIndex.set(null);
  }

  protected pageLines(direction: number): void {
    this.lineOffset.update((offset) => offset + direction * pageSize);
  }

  protected accept(checked: boolean): void {
    this.status.set('');
    try {
      this.store.setAcceptance(checked);
    } catch {
      this.status.set('The browser could not prepare the review downloads.');
    }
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

  private resetSelection(): void {
    this.status.set('');
    this.offset.set(null);
    this.query.set('');
    this.sectionFilter.set('');
    this.validationFilter.set('');
    this.reviewFilter.set('');
    this.selectedTraceIndex.set(null);
  }
}
