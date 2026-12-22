import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { lineText } from '../../../core/analysis/analysis-document';
import { resolveCandidateLocation } from '../../../core/ai-workspace/candidate-review/candidate-inspection';
import type { EvidenceReference } from '../../../core/ai-workspace/candidate-review/embedded-evidence';
import { questionUnresolved } from '../../../core/ai-workspace/reconciliation/reconciliation-input';
import {
  reconciliationLimitations,
  reconciliationResponseContract,
  reconciliationTask,
} from '../../../core/ai-workspace/reconciliation/reconciliation-request';
import { ReconciliationStore } from '../../../core/ai-workspace/reconciliation/reconciliation-store';
import { scopeFields, scopeLists } from '../../../core/evidence-package/feature-scope';
import { rawValue } from '../../../core/model/json-model';

const tabs = [
  'Input',
  'Overview',
  'Approved Intent',
  'Reconciliation Scope',
  'Unresolved Issues',
  'Request Preview',
  'Review and Export',
] as const;
const pageSize = 80;

@Component({
  selector: 'studio-reconciliation-workspace',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './reconciliation-workspace.html',
  styleUrl: './reconciliation-workspace.scss',
})
export class ReconciliationWorkspace {
  protected readonly store = inject(ReconciliationStore);
  private readonly injector = inject(Injector);
  private readonly inspector = viewChild<ElementRef<HTMLElement>>('inspector');
  protected readonly tabs = tabs;
  protected readonly tab = signal<(typeof tabs)[number]>('Input');
  protected readonly feedback = signal('');
  protected readonly task = reconciliationTask;
  protected readonly responseFields = Object.entries(reconciliationResponseContract.fields);
  protected readonly responseContract = reconciliationResponseContract;
  protected readonly limitations = reconciliationLimitations;
  protected readonly scopeFields = scopeFields;
  protected readonly scopeLists = scopeLists;
  protected readonly isUnresolved = questionUnresolved;
  protected readonly rawValue = rawValue;
  protected readonly pageSize = pageSize;
  protected readonly operative = computed(
    () => this.store.context()?.decisions.filter((item) => item.status === 'Approved') ?? [],
  );
  protected readonly contextual = computed(
    () => this.store.context()?.decisions.filter((item) => item.status !== 'Approved') ?? [],
  );
  protected readonly constraints = computed(() =>
    this.operative().filter((item) => item.type === 'Constraint'),
  );
  protected readonly byDecision = computed(
    () => new Map(this.operative().map((item) => [item.id, item])),
  );
  protected readonly scopes = computed(
    () =>
      this.store.context()?.proposals.filter((item) => this.byDecision().has(item.decisionId)) ??
      [],
  );
  protected readonly unresolved = computed(
    () => this.store.context()?.questions.filter(questionUnresolved) ?? [],
  );
  protected readonly conflicts = computed(
    () => this.store.context()?.findings.filter((item) => item.severity === 'manual') ?? [],
  );
  protected readonly evidenceRequestSummary = computed(() => {
    const requests = this.store.context()?.context.evidenceRequests ?? [];
    const counts = new Map<string, number>();
    for (const item of requests) counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
    return [...counts];
  });
  protected readonly reference = linkedSignal(() => {
    this.store.context();
    return null as EvidenceReference | null;
  });
  protected readonly evidence = computed(() => {
    const input = this.store.context();
    const reference = this.reference();
    return input && reference ? input.context.resolveEvidence(reference).evidence : null;
  });
  protected readonly location = linkedSignal(() => {
    this.store.context();
    return null as string | null;
  });
  protected readonly candidate = computed(() => {
    const input = this.store.context();
    const location = this.location();
    if (!input || location === null) return null;
    const result = resolveCandidateLocation(input.context.candidate, location);
    return 'target' in result ? result.target : null;
  });
  protected readonly questionId = linkedSignal(() => {
    this.store.context();
    return '';
  });
  protected readonly question = computed(() =>
    this.store.context()?.questions.find((item) => item.id === this.questionId()),
  );
  protected readonly offset = linkedSignal(() => {
    this.evidence();
    return 0;
  });
  protected readonly lines = computed(() => {
    const evidence = this.evidence();
    if (!evidence) return [];
    const start = evidence.range.start + this.offset();
    return Array.from(
      { length: Math.min(pageSize, evidence.range.end - start + 1) },
      (_, index) => {
        const number = start + index;
        return {
          number,
          text: lineText(
            evidence.block.text,
            evidence.starts,
            number - evidence.block.startLine + 1,
          ),
        };
      },
    );
  });

  protected open(tab: (typeof tabs)[number]): void {
    this.tab.set(tab);
    this.feedback.set('');
    this.clearInspector();
  }

  protected selectFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.feedback.set('');
    void this.store.importFile(file);
  }

  protected useSession(): void {
    this.feedback.set('');
    void this.store.useSession();
  }

  protected close(): void {
    this.feedback.set('');
    this.store.close();
  }

  protected inspectLocation(location: string): void {
    this.clearInspector();
    this.location.set(location);
    this.focusInspector();
  }

  protected inspectEvidence(reference: EvidenceReference): void {
    this.clearInspector();
    this.reference.set(reference);
    this.focusInspector();
  }

  protected inspectQuestion(id: string): void {
    this.clearInspector();
    this.questionId.set(id);
    this.focusInspector();
  }

  protected page(direction: number): void {
    this.offset.update((offset) => offset + direction * pageSize);
  }

  protected async copy(kind: 'instructions' | 'request'): Promise<void> {
    const request = kind === 'instructions' ? this.store.prepared() : this.store.exportApproved();
    if (!request) return;
    try {
      await navigator.clipboard.writeText(
        kind === 'instructions' ? request.instructions : request.json,
      );
      this.feedback.set(
        kind === 'instructions'
          ? 'Generated instructions copied.'
          : 'Complete reconciliation request JSON copied.',
      );
    } catch {
      this.feedback.set('The browser denied clipboard access.');
    }
  }

  protected download(): void {
    const request = this.store.exportApproved();
    if (!request) return;
    const link = document.createElement('a');
    let url: string | undefined;
    try {
      url = URL.createObjectURL(request.blob);
      link.href = url;
      link.download = request.filename;
      document.body.append(link);
      link.click();
      this.feedback.set('Download requested for ' + request.filename + '.');
    } catch {
      this.feedback.set('The browser could not start the download.');
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }

  private clearInspector(): void {
    this.location.set(null);
    this.reference.set(null);
    this.questionId.set('');
  }

  private focusInspector(): void {
    afterNextRender(() => this.inspector()?.nativeElement.focus(), { injector: this.injector });
  }
}
