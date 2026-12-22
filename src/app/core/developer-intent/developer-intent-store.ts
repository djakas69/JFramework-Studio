import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { AnalysisStore } from '../analysis/analysis-store';
import { CandidateReviewStore } from '../ai-workspace/candidate-review/candidate-review-store';
import { verifyPackageSource } from '../ai-workspace/evidence-package-input';
import { importIntentContext, type IntentContext } from './intent-context';
import {
  decisionFindings,
  editableStatuses,
  questionIssue,
  questionStatuses,
  unanswered,
  validateIntent,
  type DecisionFields,
  type DecisionHistory,
  type DecisionStatus,
  type IntentDecision,
  type QuestionReview,
  type QuestionReviews,
} from './intent-decisions';
import { serializeIntent } from './intent-export';

interface Workspace {
  readonly context: IntentContext | null;
  readonly decisions: readonly IntentDecision[];
  readonly reviews: QuestionReviews;
  readonly history: readonly DecisionHistory[];
  readonly nextId: number;
}

const emptyWorkspace: Workspace = {
  context: null,
  decisions: [],
  reviews: {},
  history: [],
  nextId: 1,
};

@Injectable({ providedIn: 'root' })
export class DeveloperIntentStore {
  private readonly analysis = inject(AnalysisStore);
  private readonly candidateReviews = inject(CandidateReviewStore);
  private readonly state = signal(emptyWorkspace);
  private readonly importJob = signal('');
  private readonly problem = signal('');
  private readonly result = signal<Awaited<ReturnType<typeof serializeIntent>> | null>(null);
  private readonly approval = signal<Awaited<ReturnType<typeof serializeIntent>> | null>(null);
  private readonly preparing = signal(false);
  private attempt = 0;
  private preparation = 0;

  readonly context = computed(() => this.state().context);
  readonly decisions = computed(() => this.state().decisions);
  readonly reviews = computed(() => this.state().reviews);
  readonly history = computed(() => this.state().history);
  readonly requiresConfirmation = computed(
    () => this.history().length > 0 || Object.keys(this.reviews()).length > 0,
  );
  readonly reading = this.importJob.asReadonly();
  readonly error = this.problem.asReadonly();
  readonly building = this.preparing.asReadonly();
  readonly sessionAvailable = this.candidateReviews.accepted;
  readonly verification = computed(() => {
    const context = this.context();
    return context
      ? verifyPackageSource({ data: context.request.evidence }, this.analysis.document())
      : 'unavailable';
  });
  readonly reportRevision = computed(() =>
    this.verification() === 'verified' ? this.analysis.revision() : null,
  );
  readonly findings = computed(() => {
    const context = this.context();
    if (!context) return [];
    const findings = validateIntent(context, this.decisions(), this.reviews());
    if (this.verification() === 'content-mismatch')
      findings.push({
        severity: 'error',
        message: 'The matching original report contradicts the embedded evidence text.',
      });
    return findings;
  });
  readonly canPrepare = computed(
    () =>
      !!this.context() &&
      !this.reading() &&
      this.findings().every((item) => item.severity !== 'error'),
  );
  readonly prepared = computed(() => (this.canPrepare() ? this.result() : null));
  readonly approved = computed(() => !!this.prepared() && this.approval() === this.prepared());

  constructor() {
    effect(() => {
      if (this.verification() === 'content-mismatch') this.invalidate();
    });
  }

  importFile(file: File, discard = false): Promise<boolean> {
    return this.load(file, file.name, discard);
  }

  async useSession(discard = false): Promise<boolean> {
    const review = this.candidateReviews.exportApproved()?.review;
    return review ? this.load(review.blob, review.filename, discard) : false;
  }

  close(discard = false): boolean {
    if (this.requiresConfirmation() && !discard) return false;
    this.attempt++;
    this.importJob.set('');
    this.problem.set('');
    this.invalidate();
    this.state.set(emptyWorkspace);
    return true;
  }

  questionReview(id: string): QuestionReview {
    return this.reviews()[id] ?? unanswered;
  }

  setQuestion(id: string, patch: Partial<QuestionReview>): string {
    if (this.reading()) return 'Wait for the import to finish.';
    const question = this.context()?.questions.find((item) => item.id === id);
    if (!question) return 'Select an imported question.';
    const current = this.questionReview(id);
    const next = Object.freeze({ ...current, ...patch });
    if (!questionStatuses.includes(next.status)) return 'Choose a supported question status.';
    if (patch.status || next.status === 'Deferred' || next.status === 'Not applicable') {
      const issue = questionIssue(question, next, this.decisions());
      if (issue) return issue;
    }
    if (current.note === next.note && current.status === next.status) return '';
    const reviews = { ...this.reviews() };
    if (next.status === 'Open' && !next.note) delete reviews[id];
    else reviews[id] = next;
    this.update({ ...this.state(), reviews });
    return '';
  }

  create(
    seed: Partial<Pick<DecisionFields, 'type' | 'questionIds' | 'modelLocations'>> = {},
  ): IntentDecision | null {
    const context = this.context();
    if (!context || this.reading()) return null;
    const state = this.state();
    const id = 'DI-' + String(state.nextId).padStart(3, '0');
    const decision: IntentDecision = Object.freeze({
      id,
      revision: 1,
      featureId: context.request.evidence.featureScope.identifier,
      title: '',
      type: seed.type ?? 'Clarification',
      statement: '',
      rationale: '',
      questionIds: Object.freeze([...(seed.questionIds ?? [])]),
      modelLocations: Object.freeze([...(seed.modelLocations ?? [])]),
      evidenceReferences: Object.freeze([]),
      relatedDecisionIds: Object.freeze([]),
      scopeTarget: '',
      constraintCategory: null,
      constraintScope: '',
      status: 'Draft',
    });
    this.record(state, decision, 'Created', null, state.nextId + 1);
    return decision;
  }

  edit(id: string, patch: Partial<DecisionFields>): boolean {
    const current = this.decision(id);
    if (!current) return false;
    const changed = { ...current, ...patch };
    if (patch.type && patch.type !== current.type) {
      if (patch.type !== 'Constraint') {
        changed.constraintCategory = null;
        changed.constraintScope = '';
      }
      changed.scopeTarget = '';
    }
    if (JSON.stringify(current) === JSON.stringify(changed)) return false;
    const next: IntentDecision = Object.freeze({
      ...changed,
      revision: current.revision + 1,
      status: current.status === 'Approved' ? 'Proposed' : current.status,
      questionIds: Object.freeze([...changed.questionIds]),
      modelLocations: Object.freeze([...changed.modelLocations]),
      relatedDecisionIds: Object.freeze([...changed.relatedDecisionIds]),
      evidenceReferences: Object.freeze(
        changed.evidenceReferences.map((item) => Object.freeze({ ...item })),
      ),
    });
    this.record(this.state(), next, 'Edited', current);
    return true;
  }

  setStatus(id: string, status: (typeof editableStatuses)[number]): boolean {
    const current = this.decision(id);
    if (
      !current ||
      current.status === 'Approved' ||
      !editableStatuses.includes(status) ||
      current.status === status
    )
      return false;
    this.transition(current, status, 'Status changed');
    return true;
  }

  approveDecision(id: string): readonly string[] {
    const context = this.context();
    const current = this.decision(id);
    if (!context || !current) return ['Select a decision.'];
    if (current.status !== 'Draft' && current.status !== 'Proposed')
      return ['Move the decision to Proposed before approval.'];
    const findings = decisionFindings(
      context,
      { ...current, status: 'Approved' },
      this.decisions(),
    );
    const errors = findings.filter((item) => item.severity === 'error').map((item) => item.message);
    if (errors.length) return errors;
    if (this.verification() === 'content-mismatch' && current.evidenceReferences.length)
      return ['The matching original report contradicts the embedded evidence text.'];
    this.transition(current, 'Approved', 'Approved');
    return [];
  }

  withdraw(id: string): boolean {
    const current = this.decision(id);
    if (current?.status !== 'Approved') return false;
    this.transition(current, 'Proposed', 'Approval withdrawn');
    return true;
  }

  remove(id: string): boolean {
    const current = this.decision(id);
    if (
      !current ||
      current.status === 'Approved' ||
      this.decisions().some((item) => item.relatedDecisionIds.includes(id))
    )
      return false;
    this.record(this.state(), null, 'Deleted', current);
    return true;
  }

  async prepare(): Promise<boolean> {
    const state = this.state();
    if (!state.context || !this.canPrepare() || this.building()) return false;
    if (this.prepared()) return true;
    const attempt = ++this.preparation;
    this.preparing.set(true);
    try {
      const result = await serializeIntent(
        state.context,
        state.decisions,
        state.reviews,
        state.history,
        this.findings(),
      );
      if (attempt !== this.preparation || !this.canPrepare()) return false;
      this.result.set(result);
      return true;
    } catch {
      return false;
    } finally {
      if (attempt === this.preparation) this.preparing.set(false);
    }
  }

  approveExport(checked: boolean): boolean {
    const prepared = this.prepared();
    this.approval.set(checked ? prepared : null);
    return !!prepared;
  }

  exportApproved() {
    return this.approved() ? this.prepared() : null;
  }

  private decision(id: string): IntentDecision | undefined {
    return this.reading() ? undefined : this.decisions().find((item) => item.id === id);
  }

  private transition(
    current: IntentDecision,
    status: DecisionStatus,
    event: DecisionHistory['event'],
  ): void {
    this.record(
      this.state(),
      Object.freeze({ ...current, status, revision: current.revision + 1 }),
      event,
      current,
    );
  }

  private record(
    state: Workspace,
    next: IntentDecision | null,
    event: DecisionHistory['event'],
    before: IntentDecision | null,
    nextId = state.nextId,
  ): void {
    const id = (next ?? before)!.id;
    const decisions = before
      ? state.decisions.flatMap((item) => (item.id === id ? (next ?? []) : item))
      : [...state.decisions, next!];
    const change: DecisionHistory = Object.freeze({
      sequence: state.history.length + 1,
      decisionId: id,
      revision: next?.revision ?? before!.revision + 1,
      event,
      previousStatus: before?.status ?? null,
      snapshot: next,
    });
    this.update({ ...state, nextId, decisions, history: [...state.history, change] });
  }

  private update(state: Workspace): void {
    this.invalidate();
    this.state.set(state);
  }

  private invalidate(): void {
    this.preparation++;
    this.preparing.set(false);
    this.result.set(null);
    this.approval.set(null);
  }

  private async load(blob: Blob, filename: string, discard: boolean): Promise<boolean> {
    if (this.requiresConfirmation() && !discard) return false;
    const attempt = ++this.attempt;
    this.importJob.set(filename);
    this.problem.set('');
    try {
      const context = await importIntentContext(blob, filename);
      if (attempt !== this.attempt) return false;
      this.update({ ...emptyWorkspace, context });
      return true;
    } catch (error) {
      if (attempt === this.attempt)
        this.problem.set(
          error instanceof Error
            ? error.message
            : 'The Candidate Review Package could not be read.',
        );
      return false;
    } finally {
      if (attempt === this.attempt) this.importJob.set('');
    }
  }
}
