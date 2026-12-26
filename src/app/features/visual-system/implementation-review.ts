import { Component, computed, inject, signal, resource } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { PlanningStore } from '../../core/planning/planning-store';
import { implementation, type Workspace, type Handoff } from '../../core/specification/handoff';
import {
  eligibility,
  assess,
  authority,
  compare,
  decisions,
  importResult,
  superseded,
  template,
  type Decision,
  type Assessment,
  type Attempts,
} from '../../core/specification/implementation-review';
import { requestProjectDownload } from '../../shared/project-download';

@Component({
  imports: [RouterLink, JsonPipe],
  templateUrl: './implementation-review.html',
  styleUrl: './implementation-review.scss',
})
export class ImplementationReview {
  readonly projects = inject(PlanningStore).projects;
  readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly project = this.projects.project;
  readonly back = {
    project: this.query.get('project'),
    design: this.query.get('design'),
    version: this.query.get('version'),
  };
  readonly workspace = computed<Workspace | undefined>(() => {
    const p = this.project(),
      model = this.projects.models.session();
    if (!p || p.metadata.id !== this.back.project || !model.active) return;
    return {
      projectId: p.metadata.id,
      model,
      planning: p.planning,
      designs: p.designs,
      visualDesigns: p.visualDesigns,
      specifications: p.specifications ?? [],
    };
  });
  readonly requests = computed(() => [...(this.project()?.handoffs ?? [])].reverse());
  readonly chosen = signal(this.query.get('request') ?? '');
  readonly request = computed(
    () =>
      this.requests().find((x) => x.sha256 === this.chosen()) ??
      this.requests().find(
        (x) =>
          x.body.context.binding.designId === this.back.design && x.body.purpose === implementation,
      ) ??
      this.requests().find((x) => x.body.context.binding.designId === this.back.design),
  );
  readonly rows = computed<Attempts>(() => this.project()?.attempts ?? []);
  readonly attempts = computed(() =>
    this.rows()
      .filter((r) => r.request.sha256 === this.request()?.sha256)
      .reverse(),
  );
  readonly selected = signal('');
  readonly row = computed(
    () => this.attempts().find((a) => a.sha256 === this.selected()) ?? this.attempts()[0],
  );
  readonly state = resource({
    params: () => {
      const ctx = this.workspace(),
        h = this.request();
      return ctx && h ? { ctx, h } : undefined;
    },
    loader: ({ params }) => authority(params.ctx, params.h),
  });
  readonly valid = computed(
    () => this.state.hasValue() && this.state.value() === 'Current authorized request',
  );
  readonly historical = computed(() => {
    const a = this.row();
    return !!a && superseded(this.rows(), a);
  });
  readonly scope = computed(() => {
    const a = this.row();
    return a ? compare(a.request, a.report) : undefined;
  });
  readonly current = computed(() => this.valid() && !this.historical());
  readonly latest = computed(() => this.row()?.reviews.at(-1));
  readonly accepted = computed(() => {
    const review = this.latest(),
      row = this.row();
    return (
      !!row &&
      review?.decision === 'Review accepted' &&
      !eligibility(this.scope()!, this.current(), review).invalid
    );
  });
  guard() {
    return eligibility(this.scope()!, this.current(), {
      decision: this.decision,
      items: this.items,
      findings: this.findings.split('\n'),
    });
  }
  readonly choices = decisions;
  readonly implementation = implementation;
  readonly notice = signal('');
  readonly busy = signal(false);
  readonly locked = computed(() => this.busy() || this.projects.busy());
  developer = '';
  decision: Decision = decisions[0];
  rationale = '';
  findings = '';
  items: Assessment[] = [];
  select(id: string, request = false) {
    if (request) {
      this.chosen.set(id);
      this.selected.set('');
    } else this.selected.set(id);
    this.notice.set('');
    this.reset();
  }
  constructor() {
    this.reset();
  }
  reset() {
    const last = this.latest();
    this.developer = '';
    this.decision = decisions[0];
    this.rationale = '';
    this.findings = last?.findings.join('\n') ?? '';
    this.items = (this.request()?.body.specification?.requirements ?? []).map((r) => ({
      ...(last?.items.find((i) => i.requirement === r.id) ?? {
        requirement: r.id,
        decision: decisions[0],
        finding: '',
      }),
    }));
    if (this.row()) {
      const gate = this.guard();
      this.items.forEach((item, i) => {
        if (item.decision === 'Review accepted' && gate.items[i]?.length)
          item.decision = decisions[0];
      });
    }
  }
  async update(file?: File) {
    const request = this.request(),
      ctx = this.workspace(),
      history = this.rows(),
      row = this.row(),
      project = this.project();
    if (!request || !ctx || this.locked()) return;
    this.busy.set(true);
    this.notice.set('');
    try {
      let next: Attempts;
      if (file) {
        if (file.size > 2_000_000) throw Error('Result exceeds 2 MB.');
        next = await importResult(history, request, new Uint8Array(await file.arrayBuffer()));
      } else {
        if (!row) return;
        next = await assess(ctx, history, row, {
          developer: this.developer,
          decision: this.decision,
          rationale: this.rationale,
          findings: this.findings.split('\n').filter((t) => t.trim()),
          items: this.items,
        });
      }
      if (
        ctx !== this.workspace() ||
        project !== this.project() ||
        request !== this.request() ||
        row !== this.row() ||
        !this.projects.updateAttempts(next)
      )
        throw Error('Workspace changed. Select the saved request and retry.');
      this.select(file ? next.at(-1)!.sha256 : row!.sha256);
      this.notice.set(
        (file ? 'Imported exact report bytes.' : 'Review recorded.') +
          ' Save Project to keep history.',
      );
    } catch (e) {
      this.notice.set(e instanceof Error ? e.message : 'Cannot validate submission.');
    } finally {
      this.busy.set(false);
    }
  }
  async read(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.update(file);
  }
  download(h: Handoff) {
    try {
      const text = JSON.stringify(template(h), null, 2) + '\n';
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })),
        a = document.createElement('a');
      a.href = url;
      a.download = h.body.requestId + '.result-template.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch {
      this.notice.set('Missing implementation authority.');
    }
  }
  save() {
    void this.projects.save(requestProjectDownload);
  }
}
