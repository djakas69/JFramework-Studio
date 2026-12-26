import { Component, computed, inject, signal, resource } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PlanningStore } from '../../core/planning/planning-store';
import { type Origin } from '../../core/specification/visual-input';
import {
  clarification,
  implementation,
  createRequest,
  downloadRequest,
  inspectOrigin,
  checkActive,
  originOf,
  type Handoff,
  type Workspace,
  type Intent,
} from '../../core/specification/handoff';
import { latest as latestEdition, status, json } from '../../core/specification/records';
import { latest } from '../../core/visual-system/design';
import { requestProjectDownload } from '../../shared/project-download';
import { ModelEvidenceLinks } from '../model-explorer/model-evidence-links';

@Component({
  imports: [RouterLink, JsonPipe, ModelEvidenceLinks],
  templateUrl: './handoff.html',
  styleUrl: './handoff.scss',
})
export class DesignHandoff {
  readonly store = inject(PlanningStore);
  readonly projects = this.store.projects;
  readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly id = this.query.get('design') ?? '';
  readonly key: Origin = { id: this.id, version: Number(this.query.get('version')) };
  readonly workspace = computed<Workspace | undefined>(() => {
    const project = this.projects.project(),
      model = this.store.models.session();
    if (!project || this.query.get('project') !== project.metadata.id || !model.active) return;
    return {
      projectId: project.metadata.id,
      model,
      planning: project.planning,
      designs: project.designs,
      specifications: project.specifications ?? [],
      visualDesigns: project.visualDesigns,
    };
  });
  readonly returnTo = computed(() => ({ project: this.workspace()?.projectId, visual: this.id }));
  readonly requests = computed(() => this.projects.project()?.handoffs ?? []);
  readonly library = computed(() =>
    this.requests()
      .filter((r) => r.body.context.binding.designId === this.id)
      .slice()
      .reverse(),
  );
  readonly selected = signal('');
  readonly row = computed(() => this.library().find((e) => e.sha256 === this.selected()));
  readonly text = computed(() => (this.row() ? json(this.row()!.body) : ''));
  readonly busy = signal(false);
  readonly message = signal('');
  readonly locked = computed(() => this.busy() || !!this.projects.busy());
  readonly state = resource({
    params: () => this.workspace(),
    loader: ({ params }) => inspectOrigin(params, this.key),
  });
  readonly problem = computed(() => {
    const error = this.state.error();
    return error
      ? 'Outdated or unavailable input. Reopen the current saved design to prepare another request.'
      : '';
  });
  readonly model = this.store.models.model;
  readonly inspect = computed(
    () => this.store.index()?.elements.filter((e) => e.context === 'current') ?? [],
  );
  readonly candidates = computed(() => {
    const visual = this.state.hasValue() ? this.state.value().visual : undefined;
    const nodes = [
      ...(visual?.observedSourceFacts ?? []),
      ...(visual?.approvedTargets ?? []),
      ...(visual?.otherDeclarations ?? []),
    ];
    return nodes.map((row) => {
      const { description, declaredOrder, exceptionHandlers, ...remaining } = row.original;
      return {
        row,
        description,
        order: Array.isArray(declaredOrder) ? declaredOrder : [],
        handlers: Array.isArray(exceptionHandlers) ? exceptionHandlers : [],
        remaining: Object.keys(remaining).length ? remaining : undefined,
        element: this.inspect().find(
          (e) => e.identityOffset === row.offset && e.identifier === row.id,
        ),
      };
    });
  });
  readonly validity = resource({
    params: () => {
      const ctx = this.workspace(),
        row = this.row();
      return ctx && row ? { ctx, row } : undefined;
    },
    loader: async ({ params }) => {
      try {
        await checkActive(params.ctx, params.row);
        return true;
      } catch {
        return false;
      }
    },
  });
  readonly downloadable = computed(
    () => this.validity.hasValue() && this.validity.value() && !this.locked(),
  );
  readonly clarification = clarification;
  readonly implementation = implementation;
  readonly status = status;

  async run(purpose?: Intent) {
    const ctx = this.workspace(),
      records = this.requests(),
      row = this.row(),
      text = this.text();
    if (!ctx || this.locked()) return;
    this.busy.set(true);
    this.message.set('');
    try {
      const next = purpose ? await createRequest(ctx, this.key, purpose) : undefined;
      const file = !purpose && row ? await downloadRequest(ctx, records, row, text) : undefined;
      if (
        ctx !== this.workspace() ||
        records !== this.requests() ||
        row !== this.row() ||
        (!next && !file)
      )
        throw Error('Project, saved version or preview changed. Inspect again.');
      if (!this.projects.updateHandoffs(next ? [...records, next] : file!.history))
        throw Error('Project busy or closed.');
      if (next) {
        this.selected.set(next.sha256);
        this.message.set(
          'Preview recorded. Inspect the complete JSON before export. Save Project to retain it.',
        );
      } else if (file && row) {
        const link = document.createElement('a'),
          url = URL.createObjectURL(new Blob([file.text], { type: 'application/json' }));
        link.href = url;
        link.download = row.body.requestId + '.' + row.body.purpose + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        this.message.set('Local download requested. Use Save Project to retain history.');
      }
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'Cannot prepare this request.');
    } finally {
      this.busy.set(false);
    }
  }
  save() {
    void this.projects.save(requestProjectDownload);
  }
}
