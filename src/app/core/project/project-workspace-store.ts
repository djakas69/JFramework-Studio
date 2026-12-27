import {
  type FeedbackContext,
  type Feedback,
  type FeedbackAction,
  advance,
} from '../specification/feedback';

import { sameAdoptionBase } from '../model/model-adoption';
import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AdoptionStore } from '../ai-workspace/adoption/adoption-store';
import { AiWorkspaceStore } from '../ai-workspace/ai-workspace-store';
import { CandidateReviewStore } from '../ai-workspace/candidate-review/candidate-review-store';
import { ReconciliationReviewStore } from '../ai-workspace/reconciliation-review/reconciliation-review-store';
import { ReconciliationStore } from '../ai-workspace/reconciliation/reconciliation-store';
import { AnalysisStore } from '../analysis/analysis-store';
import { DeveloperIntentStore } from '../developer-intent/developer-intent-store';
import { EvidencePackageStore } from '../evidence-package/evidence-package-store';
import { ModelStore } from '../model/model-store';
import { sameModelSession, type ModelSessionSnapshot } from '../model/model-revision';
import { PROJECT_PERSISTENCE } from './project-persistence';
import type { ProjectDownload, ProjectMetadata, ProjectSnapshot } from './project-package';

import type { Planning } from '../planning/change-plan';

type ConfirmDiscard = (message: string) => boolean;

interface OpenProject {
  readonly planning?: Planning;
  readonly designs?: readonly import('../solution-design/design').Design[];
  readonly specifications?: ProjectSnapshot['specifications'];
  readonly visualDesigns?: ProjectSnapshot['visualDesigns'];
  readonly handoffs?: ProjectSnapshot['handoffs'];
  readonly attempts?: ProjectSnapshot['attempts'];
  readonly implementationFeedback?: ProjectSnapshot['implementationFeedback'];
  readonly savedFeedback?: ProjectSnapshot['implementationFeedback'];
  readonly savedAttempts?: ProjectSnapshot['attempts'];
  readonly savedHandoffs?: ProjectSnapshot['handoffs'];
  readonly savedVisualDesigns?: ProjectSnapshot['visualDesigns'];
  readonly savedSpecifications?: ProjectSnapshot['specifications'];
  readonly savedDesigns?: ProjectSnapshot['designs'];
  readonly savedPlanning?: Planning;
  readonly planningEpoch?: number;
  readonly metadata: ProjectMetadata;
  readonly savedModel: ModelSessionSnapshot | null;
  readonly savedInfo: ProjectSnapshot['snapshot'] | null;
  readonly filename: string | null;
  readonly bytes: number | null;
  readonly artifactCount: number | null;
}

@Injectable({ providedIn: 'root' })
export class ProjectWorkspaceStore {
  readonly models = inject(ModelStore);
  private readonly persistence = inject(PROJECT_PERSISTENCE);
  private readonly analysis = inject(AnalysisStore);
  private readonly evidence = inject(EvidencePackageStore);
  private readonly generation = inject(AiWorkspaceStore);
  private readonly candidate = inject(CandidateReviewStore);
  private readonly intent = inject(DeveloperIntentStore);
  private readonly reconciliation = inject(ReconciliationStore);
  private readonly review = inject(ReconciliationReviewStore);
  private readonly adoption = inject(AdoptionStore);
  private readonly state = signal<OpenProject | null>(null);
  private readonly operation = signal<'opening' | 'saving' | null>(null);
  private readonly feedback = signal<{ text: string; error: boolean } | null>(null);

  // A revisit through Undo / Redo must not silently renew an old analysis.
  readonly project = computed(() => {
    const current = this.state();
    const planning = current?.planning;
    if (!current || !planning || current.planningEpoch === this.models.revision()) return current;
    if (planning.requests.every(({ plan }) => !plan || plan.requiresReview)) return current;
    return {
      ...current,
      planning: {
        ...planning,
        requests: planning.requests.map((request) =>
          request.plan && !request.plan.requiresReview
            ? { ...request, plan: { ...request.plan, requiresReview: true } }
            : request,
        ),
      },
    };
  });
  readonly busy = this.operation.asReadonly();
  readonly message = this.feedback.asReadonly();
  readonly dirty = computed(() => {
    const project = this.project();
    return (
      !!project &&
      (project.implementationFeedback !== project.savedFeedback ||
        project.attempts !== project.savedAttempts ||
        project.handoffs !== project.savedHandoffs ||
        project.visualDesigns !== project.savedVisualDesigns ||
        project.specifications !== project.savedSpecifications ||
        project.designs !== project.savedDesigns ||
        project.planning !== project.savedPlanning ||
        !project.savedModel ||
        !sameModelSession(project.savedModel, this.models.session()))
    );
  });

  async advanceFeedback(id: string, input: FeedbackAction) {
    const p = this.project(),
      base = this.models.adoptionBase(),
      model = this.models.session();
    if (!p || this.busy() || base.reading) throw Error('Open a stable project before continuing.');
    const ctx: FeedbackContext = {
      projectId: p.metadata.id,
      model,
      planning: p.planning,
      designs: p.designs,
      visualDesigns: p.visualDesigns,
      specifications: p.specifications ?? [],
      attempts: p.attempts ?? [],
      feedback: p.implementationFeedback ?? [],
    };
    const a = ctx.attempts.find((a) => a.sha256 === id);
    if (!a) throw Error('The saved submission is no longer available.');
    const previous = ctx.feedback.filter((r) => r.resultSha256 === id).at(-1);
    const value = await advance(ctx, a, previous, structuredClone(input));
    if (this.busy() || this.project() !== p || !sameAdoptionBase(base, this.models.adoptionBase()))
      throw Error('Workspace or revision changed. Inspect the active inputs again.');
    const next: Feedback = 'record' in value ? { ...previous!, adoption: value.record } : value;
    if ('record' in value) {
      if (!previous || !this.models.commitRevision(base.epoch, value.model, value.change))
        throw Error('Adoption refused. Inspect the active model again.');
    }
    const rows = [...ctx.feedback.filter((r) => r.id !== next.id), next];
    this.updateFeedback(rows);
    return next;
  }
  private updateFeedback(rows: NonNullable<ProjectSnapshot['implementationFeedback']>) {
    const p = this.state();
    if (!p || this.busy()) return false;
    this.state.set({ ...p, implementationFeedback: rows });
    return true;
  }
  updateAttempts(attempts: NonNullable<ProjectSnapshot['attempts']>) {
    const project = this.state();
    if (!project || this.busy()) return false;
    this.state.set({ ...project, attempts });
    return true;
  }
  updateHandoffs(handoffs: NonNullable<ProjectSnapshot['handoffs']>) {
    const project = this.state();
    if (!project || this.busy()) return false;
    this.state.set({ ...project, handoffs });
    return true;
  }
  updateVisualDesigns(visualDesigns: NonNullable<ProjectSnapshot['visualDesigns']>) {
    const project = this.state();
    if (!project || this.busy()) return false;
    this.state.set({ ...project, visualDesigns });
    return true;
  }
  updateSpecifications(specifications: NonNullable<ProjectSnapshot['specifications']>) {
    const project = this.project();
    if (!project || this.busy()) return false;
    this.state.set({ ...project, specifications });
    return true;
  }
  updateDesigns(designs: NonNullable<ProjectSnapshot['designs']>) {
    const project = this.project();
    if (!project || this.busy() || !project.planning) return false;
    this.state.set({ ...project, designs });
    return true;
  }
  updatePlanning(planning: Planning): boolean {
    const project = this.state();
    if (!project || this.busy() || project.metadata.id !== planning.projectId) return false;
    this.state.set({ ...project, planning, planningEpoch: this.models.revision() });
    return true;
  }

  constructor() {
    const window = inject(DOCUMENT).defaultView;
    effect((onCleanup) => {
      if (!this.dirty() || !window) return;
      const warn = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', warn);
      onCleanup(() => window.removeEventListener('beforeunload', warn));
    });
  }

  create(
    name: string,
    description: string,
    useWorkingModel: boolean,
    confirm: ConfirmDiscard,
  ): boolean {
    if (
      this.busy() ||
      this.models.status().kind === 'reading' ||
      (useWorkingModel && !this.models.model())
    )
      return false;
    if (!name.trim()) {
      this.fail('Enter a project name.');
      return false;
    }
    if (
      useWorkingModel &&
      this.models.history().some(({ adoption }) => adoption?.reconciliation.evolution)
    )
      return this.fail(
        'This evolution history belongs to the existing project. Save that project to preserve it.',
      );
    if (!this.confirmReplacement(confirm, useWorkingModel)) return false;
    try {
      const metadata = Object.freeze({
        id: 'PRJ-' + crypto.randomUUID(),
        name: name.trim(),
        description: description.trim(),
        createdAt: new Date().toISOString(),
      });
      if (this.state() || !useWorkingModel) this.clearSession();
      if (this.state() && useWorkingModel) this.models.invalidateRevisionLinks();
      if (!useWorkingModel) this.models.close(true);
      this.state.set({
        metadata,
        savedModel: null,
        savedInfo: null,
        filename: null,
        bytes: null,
        artifactCount: null,
      });
      this.feedback.set({
        text: 'Project created. Save a snapshot to resume work in another Studio session.',
        error: false,
      });
      return true;
    } catch (issue) {
      return this.fail(issue);
    }
  }

  async open(file: File, confirm: ConfirmDiscard): Promise<boolean> {
    if (this.busy() || this.models.status().kind === 'reading') return false;
    const model = this.models.adoptionBase();
    this.operation.set('opening');
    this.feedback.set(null);
    try {
      const saved = await this.persistence.read(file);
      if (model !== this.models.adoptionBase())
        return this.fail('The working model changed during validation. Open the project again.');
      if (!this.confirmReplacement(confirm, false)) return false;
      this.clearSession();
      this.models.restoreSession(saved.model);
      this.record(saved, this.models.session(), file.name, file.size);
      this.feedback.set({ text: `Opened ${file.name}. Project contents verified.`, error: false });
      return true;
    } catch (issue) {
      return this.fail(issue);
    } finally {
      this.operation.set(null);
    }
  }

  async save(requestDownload: (download: ProjectDownload) => void): Promise<boolean> {
    const project = this.project();
    if (!project || this.busy() || this.models.status().kind === 'reading') return false;
    const model = this.models.session();
    const base = this.models.adoptionBase();
    this.operation.set('saving');
    this.feedback.set(null);
    try {
      const download = await this.persistence.prepare(
        project.metadata,
        model,
        project.planning,
        project.designs,
        project.specifications,
        project.visualDesigns,
        project.handoffs,
        project.attempts,
        project.implementationFeedback,
      );
      if (
        this.project() !== project ||
        base !== this.models.adoptionBase() ||
        !sameModelSession(model, this.models.session())
      )
        return this.fail('The working model changed during validation. Save the project again.');
      requestDownload(download);
      this.record(download.snapshot, model, download.filename, download.blob.size);
      this.feedback.set({
        text: `Download requested for ${download.filename}. Check your browser downloads for the file.`,
        error: false,
      });
      return true;
    } catch (issue) {
      return this.fail(issue);
    } finally {
      this.operation.set(null);
    }
  }

  close(confirm: ConfirmDiscard): boolean {
    if (!this.state() || this.busy()) return false;
    if (
      this.dirty() &&
      !confirm(
        'This project has changes outside its last snapshot. Close it and discard those changes?',
      )
    )
      return false;
    this.clearSession();
    this.models.close(true);
    this.state.set(null);
    this.feedback.set({ text: 'Project closed.', error: false });
    return true;
  }

  private record(
    saved: ProjectSnapshot,
    model: ModelSessionSnapshot,
    filename: string,
    bytes: number,
  ): void {
    this.state.set({
      metadata: saved.project,
      planningEpoch: this.models.revision(),
      planning: saved.planning,
      savedPlanning: saved.planning,
      designs: saved.designs,
      savedDesigns: saved.designs,
      visualDesigns: saved.visualDesigns,
      savedVisualDesigns: saved.visualDesigns,
      handoffs: saved.handoffs,
      savedHandoffs: saved.handoffs,
      attempts: saved.attempts,
      savedAttempts: saved.attempts,
      implementationFeedback: saved.implementationFeedback,
      savedFeedback: saved.implementationFeedback,
      specifications: saved.specifications,
      savedSpecifications: saved.specifications,
      savedModel: model,
      savedInfo: saved.snapshot,
      artifactCount: saved.artifactCount,
      filename,
      bytes,
    });
  }

  private confirmReplacement(confirm: ConfirmDiscard, keepWorkingModel: boolean): boolean {
    if (this.dirty())
      return confirm(
        keepWorkingModel
          ? 'This project has changes outside its last snapshot. Create another project using the current working model and history?'
          : 'This project has changes outside its last snapshot. Replace it and discard those changes?',
      );
    if (!this.state() && !keepWorkingModel && this.models.model())
      return confirm('Replace the standalone working model and its revision history?');
    return true;
  }

  private clearSession(): void {
    this.adoption.close();
    this.review.close('request');
    this.review.close('response');
    this.reconciliation.close();
    this.intent.close(true);
    this.candidate.closeRequest();
    this.candidate.closeResponse();
    this.generation.close();
    this.evidence.clear();
    this.analysis.close();
  }

  private fail(issue: unknown): false {
    this.feedback.set({
      text:
        typeof issue === 'string'
          ? issue
          : issue instanceof Error
            ? issue.message
            : 'The project operation failed.',
      error: true,
    });
    return false;
  }
}
