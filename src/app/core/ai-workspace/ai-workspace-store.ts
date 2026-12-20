import { computed, inject, Injectable, signal } from '@angular/core';
import { AnalysisStore } from '../analysis/analysis-store';
import { EvidencePackageStore } from '../evidence-package/evidence-package-store';
import {
  importEvidencePackage,
  verifyPackageSource,
  type EvidencePackageSnapshot,
} from './evidence-package-input';
import {
  buildGenerationRequest,
  generationTask,
  type GenerationConfiguration,
  type PreparedGenerationRequest,
} from './model-generation-request';

type InputState =
  | { readonly kind: 'empty' }
  | { readonly kind: 'loading'; readonly filename: string }
  | { readonly kind: 'rejected'; readonly filename: string; readonly error: string }
  | { readonly kind: 'ready'; readonly snapshot: EvidencePackageSnapshot };

const defaultConfiguration: GenerationConfiguration = Object.freeze({
  taskType: generationTask.type,
  additionalInstructions: '',
});

@Injectable({ providedIn: 'root' })
export class AiWorkspaceStore {
  private readonly analysis = inject(AnalysisStore);
  private readonly packages = inject(EvidencePackageStore);
  private readonly inputState = signal<InputState>({ kind: 'empty' });
  private readonly config = signal(defaultConfiguration);
  private readonly prepared = signal<PreparedGenerationRequest | null>(null);
  private readonly approval = signal<PreparedGenerationRequest | null>(null);
  private readonly preparing = signal(false);
  private readonly prepareFailure = signal('');
  private inputAttempt = 0;
  private prepareAttempt = 0;

  readonly input = this.inputState.asReadonly();
  readonly configuration = this.config.asReadonly();
  readonly building = this.preparing.asReadonly();
  readonly prepareError = this.prepareFailure.asReadonly();
  readonly sessionPackageApproved = this.packages.approved;
  readonly snapshot = computed(() => {
    const input = this.input();
    return input.kind === 'ready' ? input.snapshot : null;
  });
  readonly verification = computed(() => {
    const snapshot = this.snapshot();
    return snapshot ? verifyPackageSource(snapshot, this.analysis.document()) : 'unavailable';
  });
  readonly canPrepare = computed(
    () => !!this.snapshot() && this.verification() !== 'content-mismatch',
  );
  readonly preview = computed(() => (this.canPrepare() ? this.prepared() : null));
  readonly approved = computed(() => !!this.preview() && this.approval() === this.preview());

  async importFile(file: File): Promise<boolean> {
    return this.load(file, file.name);
  }

  async importApprovedPackage(): Promise<boolean> {
    const result = this.packages.exportApproved();
    return result ? this.load(result.blob, result.filename) : false;
  }

  close(): void {
    this.inputAttempt++;
    this.invalidate();
    this.config.set(defaultConfiguration);
    this.inputState.set({ kind: 'empty' });
  }

  setAdditionalInstructions(additionalInstructions: string): void {
    if (this.config().additionalInstructions === additionalInstructions) return;
    this.invalidate();
    this.config.set(Object.freeze({ ...this.config(), additionalInstructions }));
  }

  async prepare(): Promise<boolean> {
    const snapshot = this.snapshot();
    if (!snapshot || !this.canPrepare() || this.building()) return false;
    if (this.preview()) return true;
    const attempt = ++this.prepareAttempt;
    this.preparing.set(true);
    this.prepareFailure.set('');
    try {
      const prepared = await buildGenerationRequest(snapshot, this.config());
      if (attempt !== this.prepareAttempt || !this.canPrepare()) return false;
      this.prepared.set(prepared);
      return true;
    } catch {
      if (attempt === this.prepareAttempt)
        this.prepareFailure.set(
          'The browser could not prepare the request. Check the browser context or try a smaller evidence package.',
        );
      return false;
    } finally {
      if (attempt === this.prepareAttempt) this.preparing.set(false);
    }
  }

  approve(checked: boolean): boolean {
    const request = this.preview();
    this.approval.set(checked ? request : null);
    return !!request;
  }

  exportApproved(): PreparedGenerationRequest | null {
    return this.approved() ? this.preview() : null;
  }

  private async load(blob: Blob, filename: string): Promise<boolean> {
    const attempt = ++this.inputAttempt;
    this.invalidate();
    this.config.set(defaultConfiguration);
    this.inputState.set({ kind: 'loading', filename });
    const result = await importEvidencePackage(blob, filename);
    if (attempt !== this.inputAttempt) return false;
    if ('error' in result) {
      this.inputState.set({ kind: 'rejected', filename, error: result.error });
      return false;
    }
    this.inputState.set({ kind: 'ready', snapshot: result.snapshot });
    return true;
  }

  private invalidate(): void {
    this.prepareAttempt++;
    this.prepared.set(null);
    this.approval.set(null);
    this.preparing.set(false);
    this.prepareFailure.set('');
  }
}
