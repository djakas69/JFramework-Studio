import { Injectable, computed, signal } from '@angular/core';
import type { LoadedModel, ModelFile, ModelIssue } from './json-model';
import { inspectModel } from './model-import';
import {
  sameModelSession,
  type ModelSessionSnapshot,
  type RevisionChange,
  type RevisionSnapshot,
} from './model-revision';
import {
  replacementBlocker,
  sameAdoptionBase,
  type AdoptionAuthorization,
  type AdoptionBase,
  type ModelAdoptionRecord,
} from './model-adoption';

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
    history: readonly RevisionSnapshot[];
    active: number | null;
    redo: readonly number[];
    exported: readonly number[];
  }>({
    model: null,
    status: { kind: 'idle' },
    revision: 0,
    history: [],
    active: null,
    redo: [],
    exported: [],
  });

  readonly model = computed(() => this.state().model);
  readonly status = computed(() => this.state().status);
  readonly revision = computed(() => this.state().revision);
  readonly session = computed<ModelSessionSnapshot>(
    () => {
      const { history, active, redo } = this.state();
      return { history, active, redo };
    },
    { equal: sameModelSession },
  );
  readonly original = computed(() => this.state().history[0]?.model ?? null);
  readonly history = computed(() => this.state().history.map(({ model, ...revision }) => revision));
  readonly activeId = computed(() => this.state().active);
  readonly activeAdoption = computed(() => {
    const state = this.state();
    return state.history.find((entry) => entry.id === state.active)?.adoption ?? null;
  });
  readonly adoptionBase = computed<AdoptionBase>(() => {
    const state = this.state();
    return Object.freeze({
      model: state.model,
      revisionId: state.active,
      epoch: state.revision,
      generation: this.request,
      nextRevision: state.history.length + 1,
      reading: state.status.kind === 'reading',
    });
  });
  readonly canUndo = computed(() => (this.activeId() ?? 0) > 1 && this.status().kind !== 'reading');
  readonly canRedo = computed(
    () => this.state().redo.length > 0 && this.status().kind !== 'reading',
  );
  readonly hasUnexportedChanges = computed(() => {
    const state = this.state();
    return (
      state.active !== null &&
      (state.active > 1 || !!state.history.find((entry) => entry.id === state.active)?.adoption) &&
      !state.exported.includes(state.active)
    );
  });

  async importFile(file: File, discardUnexported = false): Promise<boolean> {
    if (this.hasUnexportedChanges() && !discardUnexported) return false;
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
      history: [{ id: 1, parent: null, timestamp: new Date().toISOString(), model: result.model }],
      active: 1,
      redo: [],
      exported: [],
    });
    return true;
  }

  close(discardUnexported = false): boolean {
    if (this.hasUnexportedChanges() && !discardUnexported) return false;
    this.request++;
    this.state.set({
      model: null,
      status: { kind: 'idle' },
      revision: this.request,
      history: [],
      active: null,
      redo: [],
      exported: [],
    });
    return true;
  }

  /** Install a project snapshot already validated by the persistence boundary. */
  restoreSession(snapshot: ModelSessionSnapshot): void {
    const model = snapshot.active === null ? null : snapshot.history[snapshot.active - 1]!.model;
    this.state.set({
      ...snapshot,
      model,
      status: model ? { kind: 'ready', file: model.file } : { kind: 'idle' },
      revision: ++this.request,
      exported: snapshot.history.map(({ id }) => id),
    });
  }

  invalidateRevisionLinks(): void {
    this.state.update((state) => ({ ...state, revision: ++this.request }));
  }

  commitRevision(base: number, model: LoadedModel, change: RevisionChange): boolean {
    const state = this.state();
    if (
      state.revision !== base ||
      !state.model ||
      state.active === null ||
      state.status.kind === 'reading' ||
      model.text === state.model.text
    )
      return false;
    const id = state.history.length + 1;
    const entry = { id, parent: state.active, timestamp: new Date().toISOString(), model, change };
    this.state.set({
      ...state,
      revision: ++this.request,
      model,
      active: id,
      status: { kind: 'ready', file: model.file },
      history: [...state.history, entry],
      redo: [],
    });
    return true;
  }

  adoptReviewedCandidate(
    authorization: AdoptionAuthorization,
    projectId?: string,
  ): ModelAdoptionRecord | null {
    const { proposal, outstandingIssuesAcknowledged, replacementAuthorized, adoptionAuthorized } =
      authorization;
    const { input, base, previous } = proposal;
    const current = this.adoptionBase();
    const active = this.activeAdoption();
    const evolution = input.request.evolution?.base;
    if (
      !outstandingIssuesAcknowledged ||
      !adoptionAuthorized ||
      (current.model !== null && !replacementAuthorized) ||
      !sameAdoptionBase(base, current) ||
      input.blockers.length ||
      (evolution &&
        (evolution.projectId !== projectId ||
          evolution.revisionId !== current.revisionId ||
          evolution.adoptionId !== active?.id ||
          evolution.reviewSha256 !== active.review.sha256 ||
          evolution.modelSha256 !== active.resulting.originalBytesSha256)) ||
      replacementBlocker(current.model, input.feature) ||
      (active?.review.sha256 === input.artifact.sha256 &&
        active.resulting.originalBytesSha256 === input.candidateSha256)
    )
      return null;

    const state = this.state();
    const model = input.candidate;
    const id = current.nextRevision;
    const timestamp = new Date().toISOString();
    const adoption: ModelAdoptionRecord = Object.freeze({
      id: proposal.id,
      feature: input.feature,
      safeFeature: input.safe,
      reviewPackageId: input.packageId,
      review: input.artifact,
      originalRequest: input.request.artifact,
      originalResponse: input.response.artifact,
      reconciliation: input.request,
      preparedEpoch: base.epoch,
      previous,
      resulting: Object.freeze({
        revisionId: id,
        filename: model.file.name,
        originalBytesSha256: input.candidateSha256,
        byteSize: model.file.size,
      }),
      authorization: Object.freeze({
        outstandingIssuesAcknowledged: true,
        replacementAuthorized: !!current.model && replacementAuthorized,
        adoptionAuthorized: true,
      }),
      validationFindings: Object.freeze(
        input.analysis.findings.map((item) => Object.freeze({ ...item })),
      ),
      timestamp,
    });
    const entry: RevisionSnapshot = Object.freeze({
      id,
      parent: state.active,
      timestamp,
      model,
      adoption,
    });
    this.state.set({
      ...state,
      revision: ++this.request,
      model,
      active: id,
      status: { kind: 'ready', file: model.file },
      history: [...state.history, entry],
      redo: [],
    });
    return adoption;
  }

  undo(): boolean {
    const state = this.state();
    if (!this.canUndo() || state.active === null) return false;
    const parent = state.history.find((entry) => entry.id === state.active)?.parent;
    return this.restore(parent, [state.active, ...state.redo]);
  }

  redo(): boolean {
    const [next, ...rest] = this.state().redo;
    return this.canRedo() && this.restore(next, rest);
  }

  exportRevision() {
    const { model, active, revision } = this.state();
    if (!model || active === null) return null;
    const name = model.file.name.replace(/\.json$/i, '') + `.studio-r${active}.json`;
    return { revision, name, text: model.text };
  }

  markExportRequested(revision: number): void {
    const state = this.state();
    if (
      state.revision === revision &&
      state.active !== null &&
      !state.exported.includes(state.active)
    ) {
      this.state.set({ ...state, exported: [...state.exported, state.active] });
    }
  }

  private restore(id: number | null | undefined, redo: readonly number[]): boolean {
    const state = this.state();
    const entry = state.history.find((item) => item.id === id);
    if (!entry) return false;
    this.state.set({
      ...state,
      model: entry.model,
      revision: ++this.request,
      status: { kind: 'ready', file: entry.model.file },
      active: entry.id,
      redo,
    });
    return true;
  }

  private fail(request: number, file: ModelFile, issues: readonly ModelIssue[]): false {
    if (request === this.request) {
      this.state.update((state) => ({ ...state, status: { kind: 'failed', file, issues } }));
    }
    return false;
  }
}
