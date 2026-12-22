import { computed, inject, Injectable, signal } from '@angular/core';
import {
  replacementBlocker,
  sameAdoptionBase,
  type AdoptionAuthorization,
  type AdoptionProposal,
} from '../../model/model-adoption';
import { ModelStore } from '../../model/model-store';
import { sha256 } from '../../sha256';
import { compareModelStructure } from '../reconciliation-review/model-comparison';
import { ReconciliationReviewStore } from '../reconciliation-review/reconciliation-review-store';
import { prepareAdoptionExport } from './adoption-export';
import { importAdoptionReview, type AdoptionInput } from './adoption-input';

type Input =
  | { readonly kind: 'empty' }
  | { readonly kind: 'reading'; readonly filename: string }
  | { readonly kind: 'failed'; readonly filename: string; readonly message: string }
  | { readonly kind: 'ready'; readonly value: AdoptionInput };

@Injectable({ providedIn: 'root' })
export class AdoptionStore {
  readonly models = inject(ModelStore);
  private readonly reviews = inject(ReconciliationReviewStore);
  private readonly state = signal<Input>({ kind: 'empty' });
  private readonly staging = signal<AdoptionProposal | null>(null);
  private readonly permission = signal<AdoptionAuthorization | null>(null);
  private readonly building = signal(false);
  private readonly download = signal<{
    readonly generation: number;
    readonly data: ReturnType<typeof prepareAdoptionExport>;
  } | null>(null);
  private readonly exportApproval = signal<ReturnType<typeof prepareAdoptionExport> | null>(null);
  private importAttempt = 0;
  private prepareAttempt = 0;

  readonly input = this.state.asReadonly();
  readonly preparing = this.building.asReadonly();
  readonly sessionAvailable = this.reviews.approved;
  readonly context = computed(() => {
    const input = this.input();
    return input.kind === 'ready' ? input.value : null;
  });
  readonly blockers = computed(() => {
    const input = this.context();
    const base = this.models.adoptionBase();
    if (!input) return [];
    const conflict = replacementBlocker(base.model, input.feature);
    const adopted = this.models.activeAdoption();
    return [
      ...input.blockers,
      ...(conflict ? [conflict] : []),
      ...(base.reading ? ['Wait for the working model import to finish.'] : []),
      ...(adopted?.review.sha256 === input.artifact.sha256 &&
      adopted.resulting.originalBytesSha256 === input.candidateSha256
        ? ['This review candidate is already the active adopted working revision.']
        : []),
    ];
  });
  readonly proposal = computed(() => {
    const staged = this.staging();
    return staged &&
      staged.input === this.context() &&
      sameAdoptionBase(staged.base, this.models.adoptionBase())
      ? staged
      : null;
  });
  readonly stale = computed(() => !!this.staging() && !this.proposal());
  readonly authorization = computed(() => {
    const permission = this.permission();
    return permission?.proposal === this.proposal() ? permission : null;
  });
  readonly canAdopt = computed(() => {
    const value = this.authorization();
    return !!value?.adoptionAuthorized && !this.blockers().length;
  });
  readonly exportPreview = computed(() => {
    const download = this.download();
    return download?.generation === this.models.adoptionBase().generation &&
      this.models.activeAdoption()
      ? download.data
      : null;
  });
  readonly exportApproved = computed(
    () => !!this.exportPreview() && this.exportApproval() === this.exportPreview(),
  );

  importFile(file: File): Promise<boolean> {
    return this.load(file.name, () => importAdoptionReview(file, file.name));
  }

  async useSession(): Promise<boolean> {
    const exported = this.reviews.exportApproved();
    const request = this.reviews.request();
    const response = this.reviews.response();
    if (!exported || !request || !response) return false;
    return this.load(exported.review.filename, () =>
      importAdoptionReview(exported.review.blob, exported.review.filename, {
        request: request.artifact,
        response: response.artifact,
      }),
    );
  }

  close(): void {
    this.importAttempt++;
    this.clearProposal();
    this.clearExport();
    this.state.set({ kind: 'empty' });
  }

  async prepare(): Promise<boolean> {
    const input = this.context();
    if (!input || this.preparing() || this.blockers().length) return false;
    const base = this.models.adoptionBase();
    const attempt = ++this.prepareAttempt;
    this.staging.set(null);
    this.permission.set(null);
    this.building.set(true);
    try {
      const bytes = base.model ? new TextEncoder().encode(base.model.text) : null;
      const previous =
        base.model && base.revisionId !== null && bytes
          ? Object.freeze({
              revisionId: base.revisionId,
              filename: base.model.file.name,
              byteSize: bytes.byteLength,
              originalBytesSha256: await sha256(bytes),
            })
          : null;
      const identity = [
        '0.1',
        input.artifact.sha256,
        input.candidateSha256,
        previous?.originalBytesSha256 ?? null,
        base.epoch,
        base.nextRevision,
      ];
      const id = 'MAD-' + (await sha256(new TextEncoder().encode(JSON.stringify(identity))));
      if (
        attempt !== this.prepareAttempt ||
        input !== this.context() ||
        !sameAdoptionBase(base, this.models.adoptionBase())
      )
        return false;
      const comparison = base.model ? compareModelStructure(base.model, input.candidate) : null;
      this.staging.set(Object.freeze({ id, input, base, previous, comparison }));
      return true;
    } catch {
      return false;
    } finally {
      if (attempt === this.prepareAttempt) this.building.set(false);
    }
  }

  acknowledgeIssues(checked: boolean): void {
    const current = this.pendingAuthorization();
    if (current)
      this.permission.set({
        ...current,
        outstandingIssuesAcknowledged: checked,
        adoptionAuthorized: false,
      });
  }

  authorizeReplacement(checked: boolean): void {
    const current = this.pendingAuthorization();
    if (current?.proposal.base.model)
      this.permission.set({
        ...current,
        replacementAuthorized: checked,
        adoptionAuthorized: false,
      });
  }

  authorizeAdoption(checked: boolean): void {
    const current = this.pendingAuthorization();
    if (current)
      this.permission.set({
        ...current,
        adoptionAuthorized:
          checked &&
          current.outstandingIssuesAcknowledged &&
          (!current.proposal.base.model || current.replacementAuthorized) &&
          !this.blockers().length,
      });
  }

  adopt(): boolean {
    const authorization = this.authorization();
    if (!authorization || !this.canAdopt() || !this.models.adoptReviewedCandidate(authorization))
      return false;
    this.clearProposal();
    this.clearExport();
    return true;
  }

  prepareExport(): boolean {
    const record = this.models.activeAdoption();
    const model = this.models.model();
    const base = this.models.adoptionBase();
    if (!record || !model || base.reading) return false;
    if (this.exportPreview()) return true;
    this.exportApproval.set(null);
    this.download.set({ generation: base.generation, data: prepareAdoptionExport(record, model) });
    return true;
  }

  approveExport(checked: boolean): void {
    this.exportApproval.set(checked ? this.exportPreview() : null);
  }

  approvedDownloads() {
    return this.exportApproved() ? this.exportPreview() : null;
  }

  private pendingAuthorization(): AdoptionAuthorization | null {
    const proposal = this.proposal();
    if (!proposal) return null;
    return (
      this.authorization() ?? {
        proposal,
        outstandingIssuesAcknowledged: false,
        adoptionAuthorized: false,
        replacementAuthorized: false,
      }
    );
  }

  private async load(filename: string, read: () => Promise<AdoptionInput>): Promise<boolean> {
    const attempt = ++this.importAttempt;
    this.clearProposal();
    this.clearExport();
    this.state.set({ kind: 'reading', filename });
    try {
      const value = await read();
      if (attempt !== this.importAttempt) return false;
      this.state.set({ kind: 'ready', value });
      return true;
    } catch (issue) {
      if (attempt === this.importAttempt)
        this.state.set({
          kind: 'failed',
          filename,
          message: issue instanceof Error ? issue.message : 'The review package could not be read.',
        });
      return false;
    }
  }

  private clearProposal(): void {
    this.prepareAttempt++;
    this.building.set(false);
    this.staging.set(null);
    this.permission.set(null);
  }

  private clearExport(): void {
    this.download.set(null);
    this.exportApproval.set(null);
  }
}
