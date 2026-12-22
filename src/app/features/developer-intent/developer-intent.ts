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
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { lineText } from '../../core/analysis/analysis-document';
import {
  candidatePointer,
  resolveCandidateLocation,
} from '../../core/ai-workspace/candidate-review/candidate-inspection';
import type { EvidenceReference } from '../../core/ai-workspace/candidate-review/embedded-evidence';
import { evidenceRequestStatuses } from '../../core/ai-workspace/candidate-review/candidate-review-export';
import { generationPrinciples } from '../../core/ai-workspace/model-generation-request';
import { DeveloperIntentStore } from '../../core/developer-intent/developer-intent-store';
import {
  approvalRequirements,
  constraintCategories,
  decisionStatuses,
  decisionTypes,
  editableStatuses,
  questionStatuses,
  relatedQuestions,
  scopeActions,
  scopeProposal,
  type DecisionFields,
  type IntentDecision,
  type QuestionStatus,
} from '../../core/developer-intent/intent-decisions';
import type { IntentQuestion } from '../../core/developer-intent/intent-context';
import { intentLimitations } from '../../core/developer-intent/intent-export';
import { scopeFields, scopeLists } from '../../core/evidence-package/feature-scope';
import { rawValue } from '../../core/model/json-model';
import { ModelTree } from '../model-explorer/model-tree';

const tabs = [
  'Input',
  'Overview',
  'Open Questions',
  'Decisions',
  'Constraints',
  'Review and Export',
] as const;
const pageSize = 80;

@Component({
  selector: 'studio-developer-intent',
  imports: [NgTemplateOutlet, RouterLink, ModelTree],
  templateUrl: './developer-intent.html',
  styleUrl: './developer-intent.scss',
})
export class DeveloperIntent {
  protected readonly store = inject(DeveloperIntentStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly tabs = tabs;
  protected readonly tab = signal<(typeof tabs)[number]>('Input');
  protected readonly status = signal('');
  protected readonly errors = signal<readonly string[]>([]);
  protected readonly decisionTypes = decisionTypes;
  protected readonly decisionStatuses = decisionStatuses;
  protected readonly editableStatuses = editableStatuses;
  protected readonly constraintCategories = constraintCategories;
  protected readonly questionStatuses = questionStatuses;
  protected readonly scopeFields = scopeFields;
  protected readonly scopeLists = scopeLists;
  protected readonly principles = generationPrinciples;
  protected readonly limitations = intentLimitations;
  protected readonly pageSize = pageSize;
  protected readonly rawValue = rawValue;
  protected readonly query = signal('');
  protected readonly typeFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly selectedId = linkedSignal(() => {
    this.store.context();
    return '';
  });
  protected readonly selectedDecision = computed(() =>
    this.store.decisions().find((item) => item.id === this.selectedId()),
  );
  protected readonly filtered = computed(() => {
    const status = this.statusFilter();
    const type = this.tab() === 'Constraints' ? 'Constraint' : this.typeFilter();
    const query = this.query().trim().toLowerCase();
    return this.store
      .decisions()
      .filter(
        (item) =>
          (!type || item.type === type) &&
          (!status || item.status === status) &&
          [item.id, item.title, item.statement, item.rationale].some((value) =>
            value.toLowerCase().includes(query),
          ),
      );
  });
  protected readonly props = computed(() =>
    this.store.decisions().flatMap((decision) => scopeProposal(decision) ?? []),
  );
  protected readonly counts = computed(() => {
    const context = this.store.context();
    const decisions = this.store.decisions();
    const approved = decisions.filter((item) => item.status === 'Approved');
    const questions = context?.questions ?? [];
    const answered = questions.filter(
      (item) => this.store.questionReview(item.id).status === 'Answered',
    ).length;
    return {
      approved: approved.length,
      unapproved: decisions.length - approved.length,
      constraints: decisions.filter((item) => item.type === 'Constraint').length,
      approvedConstraints: approved.filter((item) => item.type === 'Constraint').length,
      answered,
      unanswered: questions.length - answered,
      unresolved: questions.filter((item) =>
        ['Open', 'Deferred'].includes(this.store.questionReview(item.id).status),
      ),
      deferred: questions.filter((item) => this.store.questionReview(item.id).status === 'Deferred')
        .length,
      statuses: decisionStatuses.map((status) => ({
        status,
        count: decisions.filter((item) => item.status === status).length,
      })),
      evidence: evidenceRequestStatuses.map((status) => ({
        status,
        count: context?.evidenceRequests.filter((item) => item.status === status).length ?? 0,
      })),
    };
  });

  protected readonly treeVisible = signal(false);
  protected readonly treePointer = signal<string | null>(null);
  protected readonly inspectedLocation = signal<string | null>(null);
  protected readonly inspectedCandidate = computed(() => {
    const context = this.store.context();
    const location = this.inspectedLocation();
    if (!context || location === null) return null;
    return resolveCandidateLocation(context.candidate, location);
  });
  protected readonly candidateTraces = computed(() => {
    const target = this.inspectedCandidate();
    if (!target || 'error' in target) return [];
    return this.store
      .context()!
      .traces.filter((trace) => trace.target?.row.node.offset === target.target.row.node.offset);
  });
  protected readonly inspectedReference = signal<EvidenceReference | null>(null);
  protected readonly inspectedEvidence = computed(() => {
    const reference = this.inspectedReference();
    return reference ? this.store.context()?.resolveEvidence(reference) : null;
  });
  protected readonly lineOffset = linkedSignal(() => {
    this.inspectedReference();
    return 0;
  });
  protected readonly lines = computed(() => {
    const evidence = this.inspectedEvidence()?.evidence;
    if (!evidence) return [];
    const start = evidence.range.start + this.lineOffset();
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
  protected readonly selectionId = signal('');
  protected readonly firstLine = signal<number | null>(null);
  protected readonly lastLine = signal<number | null>(null);

  protected open(tab: (typeof tabs)[number]): void {
    this.tab.set(tab);
    this.clearMessages();
  }

  protected selectFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file && this.confirmDiscard('replace'))
      void this.import(() => this.store.importFile(file, true));
  }

  protected useSession(): void {
    if (this.confirmDiscard('replace')) void this.import(() => this.store.useSession(true));
  }

  protected close(): void {
    if (!this.confirmDiscard('close')) return;
    this.store.close(true);
    this.resetEditor();
  }

  private confirmDiscard(action: 'replace' | 'close'): boolean {
    return (
      !this.store.requiresConfirmation() ||
      window.confirm(
        `Discard your developer decisions, question reviews and session history to ${action} this workspace?`,
      )
    );
  }

  private async import(load: () => Promise<boolean>): Promise<void> {
    this.clearMessages();
    if (await load()) this.resetEditor();
  }

  protected create(seed: Parameters<DeveloperIntentStore['create']>[0] = {}): void {
    const decision = this.store.create(seed);
    if (!decision) return;
    this.selectDecision(decision);
  }

  protected selectDecision(decision: IntentDecision): void {
    this.resetEditor();
    this.selectedId.set(decision.id);
    this.open(decision.type === 'Constraint' ? 'Constraints' : 'Decisions');
  }

  protected update(decision: IntentDecision, patch: Partial<DecisionFields>): void {
    this.store.edit(decision.id, patch);
    this.clearMessages();
  }

  protected setQuestion(
    id: string,
    patch: { readonly status?: QuestionStatus; readonly note?: string },
    input: HTMLSelectElement | HTMLTextAreaElement,
  ): void {
    const error = this.store.setQuestion(id, patch);
    this.errors.set(error ? [error] : []);
    if (error)
      input.value = patch.status
        ? this.store.questionReview(id).status
        : this.store.questionReview(id).note;
  }

  protected openQuestion(id: string): void {
    this.open('Open Questions');
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#question-' + id)?.focus(),
      { injector: this.injector },
    );
  }

  protected related(question: IntentQuestion) {
    return relatedQuestions(question, this.store.decisions());
  }
  protected required(decision: IntentDecision) {
    return approvalRequirements(decision);
  }
  protected readonly scopeAction = scopeActions;

  protected approveDecision(id: string): void {
    this.errors.set(this.store.approveDecision(id));
  }

  protected withdraw(id: string): void {
    this.clearMessages();
    this.store.withdraw(id);
  }

  protected remove(id: string): void {
    this.clearMessages();
    if (this.store.remove(id)) this.selectedId.set('');
    else this.errors.set(['Remove links from other decisions before deleting this decision.']);
  }

  protected associate(
    decision: IntentDecision,
    field: 'questionIds' | 'relatedDecisionIds',
    id: string,
    checked: boolean,
  ): void {
    this.update(decision, {
      [field]: checked ? [...decision[field], id] : decision[field].filter((value) => value !== id),
    });
  }

  protected chooseNode(offset: number): void {
    const row = this.store.context()?.candidate.rowsByOffset.get(offset);
    if (!row) return;
    const pointer = candidatePointer(row);
    this.treePointer.set(pointer);
    this.inspectedLocation.set(pointer);
  }

  protected linkLocation(decision: IntentDecision, location: string): void {
    if (!decision.modelLocations.includes(location))
      this.update(decision, { modelLocations: [...decision.modelLocations, location] });
    this.inspectedLocation.set(location);
  }

  protected inspectLocation(location: string): void {
    this.inspectedLocation.set(location);
  }

  protected removeLocation(decision: IntentDecision, removed: string): void {
    this.update(decision, {
      modelLocations: decision.modelLocations.filter((location) => location !== removed),
    });
  }

  protected removeEvidence(decision: IntentDecision, reference: EvidenceReference): void {
    this.update(decision, {
      evidenceReferences: decision.evidenceReferences.filter((item) => item !== reference),
    });
  }

  protected chooseEvidence(id: string): void {
    const selection = this.store
      .context()
      ?.request.evidence.evidenceSelections.find((item) => item.id === id);
    this.selectionId.set(id);
    this.firstLine.set(selection?.locator.startLine ?? null);
    this.lastLine.set(selection?.locator.endLine ?? null);
  }

  protected linkRange(decision: IntentDecision): void {
    const evidenceId = this.selectionId();
    const context = this.store.context();
    if (!context || !evidenceId || this.firstLine() === null || this.lastLine() === null) return;
    this.linkEvidence(decision, {
      evidenceId,
      baselineSha256: context.request.evidence.baselineArtifact.sha256,
      startLine: this.firstLine()!,
      endLine: this.lastLine()!,
    });
  }

  protected traceEvidence(index: number, decision?: IntentDecision): void {
    const trace = this.store.context()?.traces[index]?.evidence;
    if (!trace) return;
    const reference = {
      evidenceId: trace.selection.id,
      baselineSha256: trace.selection.locator.sha256,
      startLine: trace.range.start,
      endLine: trace.range.end,
    };
    if (decision) this.linkEvidence(decision, reference);
    else this.inspectEvidence(reference);
  }

  protected linkEvidence(decision: IntentDecision, reference: EvidenceReference): void {
    if (
      !decision.evidenceReferences.some(
        (item) => JSON.stringify(item) === JSON.stringify(reference),
      )
    )
      this.update(decision, { evidenceReferences: [...decision.evidenceReferences, reference] });
    this.inspectEvidence(reference);
  }

  protected inspectEvidence(reference: EvidenceReference): void {
    this.inspectedReference.set(reference);
  }

  protected page(direction: number): void {
    this.lineOffset.update((offset) => offset + direction * pageSize);
  }

  protected async prepare(): Promise<void> {
    this.clearMessages();
    if (!(await this.store.prepare()))
      this.errors.set(['The intent package could not be prepared. Check the validation findings.']);
  }

  protected download(): void {
    const result = this.store.exportApproved();
    if (!result) return;
    const link = document.createElement('a');
    let url: string | undefined;
    try {
      url = URL.createObjectURL(result.blob);
      link.href = url;
      link.download = result.filename;
      document.body.append(link);
      link.click();
      this.status.set('Download requested for ' + result.filename + '.');
    } catch {
      this.errors.set(['The browser could not start the download.']);
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }

  private resetEditor(): void {
    this.clearMessages();
    this.treeVisible.set(false);
    this.treePointer.set(null);
    this.inspectedLocation.set(null);
    this.inspectedReference.set(null);
    this.chooseEvidence('');
  }

  private clearMessages(): void {
    this.status.set('');
    this.errors.set([]);
  }
}
