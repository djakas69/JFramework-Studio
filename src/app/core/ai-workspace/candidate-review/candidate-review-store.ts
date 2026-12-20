import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { AnalysisStore } from '../../analysis/analysis-store';
import { AiWorkspaceStore } from '../ai-workspace-store';
import { verifyPackageSource, type SourceVerification } from '../evidence-package-input';
import {
  initialEvidenceTracking,
  initialTraceReview,
  serializeCandidateReview,
  type EvidenceRequestStatus,
  type ReviewDecision,
  type TraceStatus,
} from './candidate-review-export';
import { compareFeatureScope } from './feature-scope-review';
import { importReviewRequest, type ReviewRequest } from './review-request';
import { importReviewResponse, type ReviewFinding, type ReviewResponse } from './review-response';
import { reviewTraceability } from './traceability-review';

type Input<T> =
  | { readonly kind: 'empty' }
  | { readonly kind: 'reading'; readonly filename: string }
  | { readonly kind: 'failed'; readonly filename: string; readonly message: string }
  | { readonly kind: 'ready'; readonly value: T };

type Decisions<Status extends string> = Readonly<Record<number, ReviewDecision<Status>>>;

@Injectable({ providedIn: 'root' })
export class CandidateReviewStore {
  private readonly analysis = inject(AnalysisStore);
  private readonly workspace = inject(AiWorkspaceStore);
  private readonly requestInput = signal<Input<ReviewRequest>>({ kind: 'empty' });
  private readonly responseInput = signal<Input<ReviewResponse>>({ kind: 'empty' });
  private readonly traceDecisions = signal<Decisions<TraceStatus>>({});
  private readonly evidenceTracking = signal<Decisions<EvidenceRequestStatus>>({});
  private readonly approval = signal<{
    readonly verification: SourceVerification;
    readonly downloads: ReturnType<typeof serializeCandidateReview>;
  } | null>(null);
  private requestAttempt = 0;
  private responseAttempt = 0;

  readonly requestState = this.requestInput.asReadonly();
  readonly responseState = this.responseInput.asReadonly();
  readonly sessionRequestApproved = this.workspace.approved;
  readonly request = computed(() => {
    const state = this.requestState();
    return state.kind === 'ready' ? state.value : null;
  });
  readonly response = computed(() => {
    const state = this.responseState();
    return state.kind === 'ready' ? state.value : null;
  });
  readonly association = computed(() => {
    const request = this.request();
    const response = this.response();
    if (!request || !response) return 'waiting';
    return request.requestId === response.requestId ? 'matched' : 'mismatch';
  });
  readonly verification = computed(() => {
    const request = this.request();
    return request
      ? verifyPackageSource({ data: request.evidence }, this.analysis.document())
      : 'unavailable';
  });
  readonly verifiedReportRevision = computed(() =>
    this.verification() === 'verified' ? this.analysis.revision() : null,
  );
  private readonly traceResult = computed(() => {
    const response = this.response();
    return (
      response &&
      reviewTraceability(
        response,
        this.association() === 'matched' ? this.request()!.evidence : null,
      )
    );
  });
  readonly traces = computed(() => this.traceResult()?.traces ?? []);
  readonly findings = computed<readonly ReviewFinding[]>(() => {
    const request = this.request();
    const response = this.response();
    const findings: ReviewFinding[] = (request?.warnings ?? []).map((message) => ({
      severity: 'warning',
      message,
    }));
    if (response) {
      findings.push(...response.findings, ...(this.traceResult()?.findings ?? []));
      if (request && this.association() === 'matched') {
        findings.push(...compareFeatureScope(request, response));
        findings.push({
          severity: 'manual',
          message:
            'Assess whether the cited text supports each claim. Resolved locators do not establish semantic support or complete factual coverage.',
        });
      } else if (request) {
        findings.push({
          severity: 'error',
          message: 'The response request ID does not match the imported request.',
        });
      }
    }
    return findings;
  });
  readonly canAccept = computed(
    () =>
      this.association() === 'matched' &&
      this.verification() !== 'content-mismatch' &&
      !!this.response()?.candidate &&
      this.findings().every((item) => item.severity !== 'error'),
  );
  readonly accepted = computed(
    () => this.canAccept() && this.approval()?.verification === this.verification(),
  );

  constructor() {
    effect(() => {
      const approval = this.approval();
      if (approval && approval.verification !== this.verification()) this.approval.set(null);
    });
  }

  importRequest(file: File): Promise<boolean> {
    return this.loadRequest(file, file.name);
  }

  async useApprovedRequest(): Promise<boolean> {
    const current = this.workspace.exportApproved();
    return current ? this.loadRequest(current.blob, current.filename) : false;
  }

  async importResponse(file: File): Promise<boolean> {
    const attempt = ++this.responseAttempt;
    return this.load(
      this.responseInput.set,
      () => this.responseAttempt === attempt,
      file.name,
      () => importReviewResponse(file, file.name),
    );
  }

  closeRequest(): void {
    this.requestAttempt++;
    this.invalidateInputs();
    this.requestInput.set({ kind: 'empty' });
  }

  closeResponse(): void {
    this.responseAttempt++;
    this.invalidateInputs();
    this.responseInput.set({ kind: 'empty' });
  }

  traceReview(index: number): ReviewDecision<TraceStatus> {
    return this.traceDecisions()[index] ?? initialTraceReview;
  }

  requestReview(index: number): ReviewDecision<EvidenceRequestStatus> {
    return this.evidenceTracking()[index] ?? initialEvidenceTracking;
  }

  updateTrace(index: number, patch: Partial<ReviewDecision<TraceStatus>>): void {
    if (this.association() !== 'matched' || !this.traces()[index]) return;
    this.updateDecision(this.traceDecisions, index, this.traceReview(index), patch);
  }

  updateEvidenceRequest(
    index: number,
    patch: Partial<ReviewDecision<EvidenceRequestStatus>>,
  ): void {
    if (
      this.association() !== 'matched' ||
      !this.response()?.additionalEvidenceRequests.some((item) => item.index === index)
    )
      return;
    this.updateDecision(this.evidenceTracking, index, this.requestReview(index), patch);
  }

  setAcceptance(checked: boolean): boolean {
    this.approval.set(null);
    if (!checked || !this.canAccept()) return false;
    const verification = this.verification();
    this.approval.set({
      verification,
      downloads: serializeCandidateReview(
        this.request()!,
        this.response()!,
        this.findings(),
        this.traces(),
        verification,
        this.traceDecisions(),
        this.evidenceTracking(),
      ),
    });
    return true;
  }

  exportApproved(): ReturnType<typeof serializeCandidateReview> | null {
    return this.accepted() ? this.approval()!.downloads : null;
  }

  private loadRequest(blob: Blob, filename: string): Promise<boolean> {
    const attempt = ++this.requestAttempt;
    return this.load(
      this.requestInput.set,
      () => this.requestAttempt === attempt,
      filename,
      () => importReviewRequest(blob, filename),
    );
  }

  private async load<T>(
    write: (input: Input<T>) => void,
    current: () => boolean,
    filename: string,
    read: () => Promise<T>,
  ): Promise<boolean> {
    this.invalidateInputs();
    write({ kind: 'reading', filename });
    try {
      const value = await read();
      if (!current()) return false;
      write({ kind: 'ready', value });
      return true;
    } catch (error) {
      if (current())
        write({
          kind: 'failed',
          filename,
          message: error instanceof Error ? error.message : 'The artifact could not be read.',
        });
      return false;
    }
  }

  private updateDecision<Status extends string>(
    record: { update: (change: (state: Decisions<Status>) => Decisions<Status>) => void },
    index: number,
    previous: ReviewDecision<Status>,
    patch: Partial<ReviewDecision<Status>>,
  ): void {
    const next = Object.freeze({ ...previous, ...patch });
    if (next.status === previous.status && next.note === previous.note) return;
    this.approval.set(null);
    record.update((state) => ({ ...state, [index]: next }));
  }

  private invalidateInputs(): void {
    this.approval.set(null);
    this.traceDecisions.set({});
    this.evidenceTracking.set({});
  }
}
