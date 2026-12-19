import { Injectable, computed, signal } from '@angular/core';
import type { LoadedModel, ModelFile, ModelIssue } from './json-model';
import { inspectModel } from './model-import';

type ImportStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'reading'; readonly file: ModelFile }
  | { readonly kind: 'ready'; readonly file: ModelFile }
  | { readonly kind: 'failed'; readonly file: ModelFile; readonly issues: readonly ModelIssue[] };

@Injectable({ providedIn: 'root' })
export class ModelStore {
  private request = 0;
  private readonly state = signal<{
    model: LoadedModel | null;
    status: ImportStatus;
    revision: number;
  }>({
    model: null,
    status: { kind: 'idle' },
    revision: 0,
  });

  readonly model = computed(() => this.state().model);
  readonly status = computed(() => this.state().status);
  readonly revision = computed(() => this.state().revision);

  async importFile(file: File): Promise<boolean> {
    const request = ++this.request;
    const metadata = { name: file.name, size: file.size, lastModified: file.lastModified };
    this.state.update((state) => ({ ...state, status: { kind: 'reading', file: metadata } }));

    let text: string;
    try {
      const bytes = await file.arrayBuffer();
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      return this.fail(request, metadata, [
        {
          severity: 'error',
          message: 'The file could not be read as UTF-8. Choose a readable UTF-8 JSON file.',
        },
      ]);
    }
    if (request !== this.request) return false;

    const result = inspectModel(metadata, text);
    if ('issues' in result) return this.fail(request, metadata, result.issues);
    this.state.set({
      model: result.model,
      status: { kind: 'ready', file: metadata },
      revision: request,
    });
    return true;
  }

  close(): void {
    this.request++;
    this.state.set({ model: null, status: { kind: 'idle' }, revision: this.request });
  }

  private fail(request: number, file: ModelFile, issues: readonly ModelIssue[]): false {
    if (request === this.request) {
      this.state.update((state) => ({ ...state, status: { kind: 'failed', file, issues } }));
    }
    return false;
  }
}
