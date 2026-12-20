import { Injectable, computed, signal } from '@angular/core';
import type { AnalysisDocument, AnalysisFile } from './analysis-document';
import { inspectAnalysis, type AnalysisWorkerMessage, type ImportPhase } from './analysis-import';

type Status =
  | { readonly kind: 'idle' }
  | { readonly kind: 'reading'; readonly file: string; readonly phase: ImportPhase }
  | { readonly kind: 'ready' }
  | { readonly kind: 'failed'; readonly file: string; readonly error: string };

interface ImportJob {
  readonly resolve: (success: boolean) => void;
  worker?: Worker;
}

@Injectable({ providedIn: 'root' })
export class AnalysisStore {
  private job: ImportJob | undefined;
  private readonly state = signal<{
    document: AnalysisDocument | null;
    revision: number;
    status: Status;
  }>({
    document: null,
    revision: 0,
    status: { kind: 'idle' },
  });
  readonly document = computed(() => this.state().document);
  readonly revision = computed(() => this.state().revision);
  readonly status = computed(() => this.state().status);

  importFile(file: File): Promise<boolean> {
    this.cancelImport();
    return new Promise((resolve) => {
      const job: ImportJob = { resolve };
      this.job = job;
      const metadata = { name: file.name, size: file.size, lastModified: file.lastModified };
      this.progress(job, file.name, 'Reading bytes');
      if (typeof Worker === 'undefined') {
        void this.importLocally(job, file, metadata);
        return;
      }
      try {
        const worker = new Worker(new URL('./analysis-import.worker', import.meta.url), {
          type: 'module',
        });
        job.worker = worker;
        worker.onmessage = ({ data }: MessageEvent<AnalysisWorkerMessage>) => {
          if ('phase' in data) this.progress(job, file.name, data.phase);
          else this.complete(job, file.name, data);
        };
        worker.onerror = () =>
          this.complete(job, file.name, {
            error: 'The browser could not process the analysis file in its worker.',
          });
        worker.postMessage(file);
      } catch {
        job.worker?.terminate();
        job.worker = undefined;
        void this.importLocally(job, file, metadata);
      }
    });
  }

  cancelImport(): void {
    const job = this.job;
    if (!job) return;
    this.job = undefined;
    job.worker?.terminate();
    this.state.update((state) => ({
      ...state,
      status: { kind: state.document ? 'ready' : 'idle' },
    }));
    job.resolve(false);
  }

  close(): void {
    this.cancelImport();
    this.state.update(({ revision }) => ({
      document: null,
      revision: revision + 1,
      status: { kind: 'idle' },
    }));
  }

  private async importLocally(job: ImportJob, file: File, metadata: AnalysisFile): Promise<void> {
    try {
      const bytes = await file.arrayBuffer();
      if (this.job !== job) return;
      const document = await inspectAnalysis(metadata, bytes, (phase) =>
        this.progress(job, file.name, phase),
      );
      this.complete(job, file.name, { document });
    } catch (error) {
      this.complete(job, file.name, {
        error: error instanceof Error ? error.message : 'The analysis file could not be imported.',
      });
    }
  }

  private progress(job: ImportJob, file: string, phase: ImportPhase): void {
    if (this.job === job)
      this.state.update((state) => ({ ...state, status: { kind: 'reading', file, phase } }));
  }

  private complete(
    job: ImportJob,
    file: string,
    result: { document: AnalysisDocument } | { error: string },
  ): void {
    if (this.job !== job) return;
    this.job = undefined;
    job.worker?.terminate();
    if ('document' in result) {
      this.state.update(({ revision }) => ({
        document: result.document,
        revision: revision + 1,
        status: { kind: 'ready' },
      }));
      job.resolve(true);
    } else {
      this.state.update((state) => ({
        ...state,
        status: { kind: 'failed', file, error: result.error },
      }));
      job.resolve(false);
    }
  }
}
