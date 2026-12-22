import { computed, inject, Injectable, signal } from '@angular/core';
import { ReconciliationStore } from '../reconciliation/reconciliation-store';
import { analyzeReconciliation } from './review-analysis';
import {
  assessmentStatuses,
  initialAssessment,
  reconciliationReviewExport,
  type Assessment,
  type ReviewExport,
} from './review-export';
import {
  importReviewReconciliationRequest,
  type ReviewReconciliationRequest,
} from './review-request';
import {
  importReviewReconciliationResponse,
  type ReviewReconciliationResponse,
} from './review-response';

type Input<T> =
  | { readonly kind: 'empty' }
  | { readonly kind: 'reading'; readonly filename: string }
  | { readonly kind: 'failed'; readonly filename: string; readonly message: string }
  | { readonly kind: 'ready'; readonly value: T };

@Injectable({ providedIn: 'root' })
export class ReconciliationReviewStore {
  private readonly workspace = inject(ReconciliationStore);
  private readonly requestInput = signal<Input<ReviewReconciliationRequest>>({ kind: 'empty' });
  private readonly responseInput = signal<Input<ReviewReconciliationResponse>>({ kind: 'empty' });
  private readonly decisionReviews = signal<Readonly<Record<string, Assessment>>>({});
  private readonly verificationReviews = signal<Readonly<Record<string, Assessment>>>({});
  private readonly issueRecord = signal<Readonly<Record<string, string>>>({});
  private readonly acceptance = signal(false);
  private readonly preview = signal<ReviewExport | null>(null);
  private readonly exportApproval = signal<ReviewExport | null>(null);
  private readonly preparing = signal(false);
  private attemptRequest = 0;
  private attemptResponse = 0;
  private epoch = 0;

  readonly requestState = this.requestInput.asReadonly();
  readonly responseState = this.responseInput.asReadonly();
  readonly issueNotes = this.issueRecord.asReadonly();
  readonly sessionAvailable = this.workspace.approved;
  readonly building = this.preparing.asReadonly();
  readonly prepared = this.preview.asReadonly();
  readonly approved = computed(
    () => !!this.prepared() && this.exportApproval() === this.prepared(),
  );
  readonly request = computed(() => {
    const state = this.requestState();
    return state.kind === 'ready' ? state.value : null;
  });
  readonly response = computed(() => {
    const state = this.responseState();
    return state.kind === 'ready' ? state.value : null;
  });
  readonly pair = computed(() => {
    const request = this.request();
    const response = this.response();
    if (!request || !response) return 'waiting';
    return request.requestId === response.requestId ? 'matched' : 'mismatch';
  });
  readonly analysis = computed(() =>
    this.pair() === 'matched' ? analyzeReconciliation(this.request()!, this.response()!) : null,
  );
  readonly canAccept = computed(
    () => this.analysis()?.findings.every((item) => item.severity !== 'error') ?? false,
  );
  readonly accepted = computed(() => this.canAccept() && this.acceptance());

  importRequest(file: File): Promise<boolean> {
    return this.loadRequest(file, file.name);
  }

  async useSession(): Promise<boolean> {
    const request = this.workspace.exportApproved();
    return request ? this.loadRequest(request.blob, request.filename) : false;
  }

  importResponse(file: File): Promise<boolean> {
    const attempt = ++this.attemptResponse;
    return this.load(
      this.responseInput.set,
      () => this.attemptResponse === attempt,
      file.name,
      () => importReviewReconciliationResponse(file, file.name),
    );
  }

  close(kind: 'request' | 'response'): void {
    this.resetInputs();
    if (kind === 'request') {
      this.attemptRequest++;
      this.requestInput.set({ kind: 'empty' });
    } else {
      this.attemptResponse++;
      this.responseInput.set({ kind: 'empty' });
    }
  }

  assessment(kind: 'decision' | 'verification', key: string): Assessment {
    return (
      (kind === 'decision' ? this.decisionReviews() : this.verificationReviews())[key] ??
      initialAssessment
    );
  }

  assess(kind: 'decision' | 'verification', key: string, patch: Partial<Assessment>): void {
    const analysis = this.analysis();
    if (
      !analysis ||
      !(kind === 'decision'
        ? analysis.reviewed.some((item) => item.decision.id === key)
        : analysis.scenarios.some((item) => item.reviewKey === key))
    )
      return;
    const previous = this.assessment(kind, key);
    const next = Object.freeze({ ...previous, ...patch });
    if (
      !assessmentStatuses.includes(next.status) ||
      (next.status === previous.status && next.note === previous.note)
    )
      return;
    const reviews = kind === 'decision' ? this.decisionReviews : this.verificationReviews;
    reviews.update((state) => ({ ...state, [key]: next }));
    this.invalidate();
  }

  note(key: string, text: string): void {
    if (!this.analysis() || (this.issueNotes()[key] ?? '') === text) return;
    this.issueRecord.update((record) => ({ ...record, [key]: text }));
    this.invalidate();
  }

  accept(accepted: boolean): boolean {
    this.invalidate();
    const allowed = accepted && this.canAccept();
    this.acceptance.set(allowed);
    return allowed;
  }

  async prepare(): Promise<boolean> {
    if (!this.accepted() || this.building()) return false;
    if (this.prepared()) return true;
    const epoch = this.epoch;
    this.preparing.set(true);
    try {
      const prepared = await reconciliationReviewExport(
        this.request()!,
        this.response()!,
        this.analysis()!,
        this.decisionReviews(),
        this.verificationReviews(),
        this.issueNotes(),
      );
      if (epoch !== this.epoch || !this.accepted()) return false;
      this.preview.set(prepared);
      return true;
    } catch {
      return false;
    } finally {
      if (epoch === this.epoch) this.preparing.set(false);
    }
  }

  approve(checked: boolean): boolean {
    const prepared = this.accepted() ? this.prepared() : null;
    this.exportApproval.set(checked ? prepared : null);
    return !!prepared;
  }

  exportApproved(): ReviewExport | null {
    return this.accepted() && this.approved() ? this.prepared() : null;
  }

  private loadRequest(blob: Blob, filename: string): Promise<boolean> {
    const attempt = ++this.attemptRequest;
    return this.load(
      this.requestInput.set,
      () => this.attemptRequest === attempt,
      filename,
      () => importReviewReconciliationRequest(blob, filename),
    );
  }

  private async load<T>(
    write: (input: Input<T>) => void,
    current: () => boolean,
    filename: string,
    read: () => Promise<T>,
  ): Promise<boolean> {
    this.resetInputs();
    write({ kind: 'reading', filename });
    try {
      const value = await read();
      if (!current()) return false;
      write({ kind: 'ready', value });
      return true;
    } catch (issue) {
      if (current())
        write({
          kind: 'failed',
          filename,
          message: issue instanceof Error ? issue.message : 'The artifact could not be read.',
        });
      return false;
    }
  }

  private resetInputs(): void {
    this.invalidate();
    this.decisionReviews.set({});
    this.verificationReviews.set({});
    this.issueRecord.set({});
  }

  private invalidate(): void {
    this.epoch++;
    this.acceptance.set(false);
    this.preview.set(null);
    this.exportApproval.set(null);
    this.preparing.set(false);
  }
}
