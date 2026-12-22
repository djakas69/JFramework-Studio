import { computed, inject, Injectable, signal } from '@angular/core';
import { DeveloperIntentStore } from '../../developer-intent/developer-intent-store';
import { importReconciliationInput, type ReconciliationInput } from './reconciliation-input';
import {
  buildReconciliationRequest,
  type PreparedReconciliation,
  type ReconciliationConfiguration,
} from './reconciliation-request';

type InputState =
  | { readonly kind: 'empty' }
  | { readonly kind: 'reading'; readonly filename: string }
  | { readonly kind: 'failed'; readonly filename: string; readonly message: string }
  | { readonly kind: 'ready'; readonly value: ReconciliationInput };

const defaults: ReconciliationConfiguration = Object.freeze({ additionalInstructions: '' });

@Injectable({ providedIn: 'root' })
export class ReconciliationStore {
  private readonly intent = inject(DeveloperIntentStore);
  private readonly inputState = signal<InputState>({ kind: 'empty' });
  private readonly config = signal(defaults);
  private readonly request = signal<PreparedReconciliation | null>(null);
  private readonly approval = signal<PreparedReconciliation | null>(null);
  private readonly preparing = signal(false);
  private readonly failure = signal('');
  private importAttempt = 0;
  private prepareAttempt = 0;

  readonly input = this.inputState.asReadonly();
  readonly configuration = this.config.asReadonly();
  readonly prepared = this.request.asReadonly();
  readonly building = this.preparing.asReadonly();
  readonly prepareError = this.failure.asReadonly();
  readonly sessionAvailable = this.intent.approved;
  readonly approved = computed(() => !!this.prepared() && this.approval() === this.prepared());
  readonly context = computed(() => {
    const state = this.input();
    return state.kind === 'ready' ? state.value : null;
  });

  importFile(file: File): Promise<boolean> {
    return this.load(file, file.name);
  }

  async useSession(): Promise<boolean> {
    const source = this.intent.exportApproved();
    return source ? this.load(source.blob, source.filename) : false;
  }

  close(): void {
    this.importAttempt++;
    this.invalidate();
    this.config.set(defaults);
    this.inputState.set({ kind: 'empty' });
  }

  setAdditionalInstructions(additionalInstructions: string): void {
    if (!this.context() || this.config().additionalInstructions === additionalInstructions) return;
    this.invalidate();
    this.config.set(Object.freeze({ additionalInstructions }));
  }

  async prepare(): Promise<boolean> {
    const context = this.context();
    if (!context || this.building()) return false;
    if (this.prepared()) return true;
    const attempt = ++this.prepareAttempt;
    this.preparing.set(true);
    this.failure.set('');
    try {
      const prepared = await buildReconciliationRequest(context, this.config());
      if (attempt !== this.prepareAttempt) return false;
      this.request.set(prepared);
      return true;
    } catch {
      if (attempt === this.prepareAttempt)
        this.failure.set('The reconciliation request could not be prepared.');
      return false;
    } finally {
      if (attempt === this.prepareAttempt) this.preparing.set(false);
    }
  }

  approve(checked: boolean): boolean {
    const prepared = this.prepared();
    this.approval.set(checked ? prepared : null);
    return !!prepared;
  }

  exportApproved(): PreparedReconciliation | null {
    return this.approved() ? this.prepared() : null;
  }

  private async load(blob: Blob, filename: string): Promise<boolean> {
    const attempt = ++this.importAttempt;
    this.invalidate();
    this.config.set(defaults);
    this.inputState.set({ kind: 'reading', filename });
    try {
      const value = await importReconciliationInput(blob, filename);
      if (attempt !== this.importAttempt) return false;
      this.inputState.set({ kind: 'ready', value });
      return true;
    } catch (issue) {
      if (attempt === this.importAttempt)
        this.inputState.set({
          kind: 'failed',
          filename,
          message: issue instanceof Error ? issue.message : 'The intent package could not be read.',
        });
      return false;
    }
  }

  private invalidate(): void {
    this.prepareAttempt++;
    this.request.set(null);
    this.approval.set(null);
    this.preparing.set(false);
    this.failure.set('');
  }
}
