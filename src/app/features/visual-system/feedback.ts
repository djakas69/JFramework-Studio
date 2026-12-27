import { Component, computed, inject, signal, resource } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PlanningStore } from '../../core/planning/planning-store';
import { AnalysisStore } from '../../core/analysis/analysis-store';
import { implementation } from '../../core/specification/handoff';
import {
  type FeedbackContext,
  type Feedback,
  type SourceKind,
  inspectFeedback,
  decisions25,
  type FeedbackAction,
} from '../../core/specification/feedback';
import { requestProjectDownload } from '../../shared/project-download';

@Component({
  imports: [RouterLink, JsonPipe],
  templateUrl: './feedback.html',
  styleUrl: './feedback.scss',
})
export class ImplementationFeedback {
  readonly projects = inject(PlanningStore).projects;
  readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly project = this.projects.project;
  readonly input = inject(AnalysisStore);
  readonly doc = this.input.document;
  readonly selected = signal('');
  readonly key = this.query.get('result');
  readonly workspace = computed<FeedbackContext | undefined>(() => {
    const p = this.project(),
      model = this.projects.models.session();
    if (!p || p.metadata.id !== this.query.get('project') || !model.active) return;
    return {
      projectId: p.metadata.id,
      model,
      planning: p.planning,
      designs: p.designs,
      visualDesigns: p.visualDesigns,
      specifications: p.specifications ?? [],
      attempts: p.attempts ?? [],
      feedback: p.implementationFeedback ?? [],
    };
  });
  readonly request = computed(() =>
    this.project()?.handoffs?.find((h) => h.sha256 === this.query.get('request')),
  );
  readonly row = computed(() =>
    this.workspace()?.attempts.find(
      (a) => a.sha256 === this.key && a.request.sha256 === this.request()?.sha256,
    ),
  );
  readonly records = computed(
    () =>
      this.workspace()
        ?.feedback.filter((f) => f.resultSha256 === this.key)
        .slice()
        .reverse() ?? [],
  );
  readonly record = computed(
    () => this.records().find((x) => x.id === this.selected()) ?? this.records()[0],
  );
  readonly state = resource({
    params: () => {
      const ctx = this.workspace(),
        a = this.row(),
        r = this.record();
      return ctx && a ? { ctx, a, r } : undefined;
    },
    loader: ({ params }) => inspectFeedback(params.ctx, params.a, params.r),
  });
  readonly back = computed(() => ({
    project: this.query.get('project'),
    design: this.request()?.body.context.binding.designId,
    version: this.request()?.body.context.binding.version,
    request: this.request()?.sha256,
  }));
  readonly locked = computed(
    () => this.projects.busy() || this.busy() || !!this.projects.models.adoptionBase().reading,
  );
  readonly messages = signal('');
  readonly busy = signal(false);
  readonly choices = decisions25;
  decision?: (typeof decisions25)[number];
  reviewer = '';
  rationale = '';
  adopter = '';
  reason = '';
  kind: SourceKind = 'unavailable';
  checked = new Set<string>();
  reviewAck = false;
  replace = false;
  ack = false;
  approve = false;
  previewAck = false;
  select(id: string) {
    this.selected.set(id);
    this.decision = undefined;
    this.checked = new Set();
    this.reviewAck = this.replace = this.ack = this.approve = this.previewAck = false;
    this.reviewer = this.rationale = this.adopter = this.reason = '';
  }
  mark(id: string, on: boolean) {
    if (on) this.checked.add(id);
    else this.checked.delete(id);
  }
  async run(action: FeedbackAction) {
    if (this.locked()) return;
    this.busy.set(true);
    this.messages.set('');
    try {
      const r = await this.projects.advanceFeedback(this.key!, action);
      this.select(r.id);
      this.messages.set(
        (r.adoption
          ? 'Adopted R' + r.adoption.revision
          : r.review
            ? 'Developer review saved.'
            : r.analysis
              ? 'Analysis recorded. Inspect source evidence and candidate.'
              : 'Request prepared for inspection.') + ' Save Project to keep this record.',
      );
    } catch (e) {
      this.messages.set(e instanceof Error ? e.message : 'Cannot advance feedback.');
    } finally {
      this.busy.set(false);
    }
  }
  async analyze(input: HTMLInputElement, r: Feedback) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.locked()) return;
    const doc = this.doc(),
      ctx = this.workspace();
    try {
      if (file.size > 500000) throw Error('Use an analysis JSON up to 500 KB.');
      if (r.kind !== 'unavailable' && (!doc || doc.file.size > 500000))
        throw Error('Select the sanitized source report first.');
      const response = new Uint8Array(await file.arrayBuffer());
      if (ctx !== this.workspace() || r !== this.record() || doc !== this.doc())
        throw Error('Review the current source, operation and project before importing.');
      await this.run({
        stage: 'analysis',
        id: r.id,
        response,
        source: doc && r.kind !== 'unavailable' ? new TextEncoder().encode(doc.text) : undefined,
      });
    } catch (e) {
      this.messages.set(e instanceof Error ? e.message : 'Cannot read analysis.');
    }
  }
  async source(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 500000) {
      this.messages.set('Use a sanitized report up to 500 KB.');
      return;
    }
    if (!(await this.input.importFile(file)))
      this.messages.set('Cannot read analysis. Inspect Analysis diagnostics.');
  }
  review(r: Feedback, outcome: string) {
    const decision = this.choices.find((choice) => choice === outcome);
    if (!decision) {
      this.messages.set('Select a valid review outcome.');
      return;
    }
    void this.run({
      stage: 'review',
      id: r.id,
      vote: {
        developer: this.reviewer,
        rationale: this.rationale,
        decision,
        checked: [...this.checked],
        acknowledged: this.reviewAck,
      },
    });
  }
  commit(r: Feedback) {
    void this.run({
      stage: 'adopt',
      id: r.id,
      developer: this.adopter,
      reason: this.reason,
      replace: this.replace,
      acknowledge: this.ack,
      authorize: this.approve,
    });
  }
  async download(r: Feedback) {
    const ctx = this.workspace(),
      a = this.row(),
      text = this.state.value()?.packet?.text;
    if (!ctx || !a || !text || !this.previewAck || this.locked()) return;
    this.busy.set(true);
    try {
      const { assertCurrent, requestArtifact } = await import('../../core/specification/feedback');
      await assertCurrent(ctx, a, r);
      if (
        text !== (await requestArtifact(a, r)).text ||
        ctx !== this.workspace() ||
        r !== this.record() ||
        !this.previewAck
      )
        throw Error('Inspect the exact request again.');
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })),
        link = document.createElement('a');
      link.href = url;
      link.download = r.id + '.post-implementation-request.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.messages.set(
        'Requested local download. Source material is supplied separately and never inferred.',
      );
    } catch {
      this.messages.set('Request changed or authority is historical. Check the original handoff.');
    } finally {
      this.busy.set(false);
    }
  }
  save() {
    void this.projects.save(requestProjectDownload);
  }
}
