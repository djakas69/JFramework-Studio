import { Component, computed, inject, signal, linkedSignal, resource } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';

import { PlanningStore } from '../../core/planning/planning-store';
import { validTargets, type PlanItem } from '../../core/planning/change-plan';
import { readJsonArtifact, type JsonArtifact } from '../../core/ai-workspace/artifact-json';
import { digest, planningScope } from '../../core/solution-design/context';
import {
  origin,
  prepare,
  validateResponse,
  choices,
  canLink,
  response,
  fields,
  decisions,
  type Design,
  type Alternative,
  type Review,
} from '../../core/solution-design/design';
import { requestProjectDownload } from '../../shared/project-download';

@Component({
  imports: [RouterLink],
  templateUrl: './solution-designer.html',
  styleUrl: './solution-designer.scss',
})
export class SolutionDesigner {
  readonly store = inject(PlanningStore);
  readonly projects = this.store.projects;
  readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly business = computed(() =>
    this.store
      .requests()
      .find(
        (b) =>
          b.id === this.query.get('request') &&
          b.plan?.id === this.query.get('plan') &&
          this.projects.project()?.metadata.id === this.query.get('project'),
      ),
  );
  readonly plan = computed(() => this.business()?.plan);
  readonly itemId = signal(this.query.get('item') ?? '');
  readonly item = computed(() =>
    this.plan()?.items.find((i) => i.id === (this.itemId() || this.plan()?.items[0]?.id)),
  );
  readonly records = computed(() =>
    (this.projects.project()?.designs ?? []).filter(
      (d) => origin(d).itemId === this.item()?.id && origin(d).planId === this.plan()?.id,
    ),
  );
  readonly selected = linkedSignal(() => this.records().at(-1)?.request.sha256);
  readonly record = computed(() =>
    this.records().find((d) => d.request.sha256 === this.selected()),
  );
  readonly options = computed(() => (this.record() ? choices(this.record()!) : []));
  readonly locked = computed(() => {
    const plan = this.plan();
    return (
      !plan ||
      this.store.stale(plan) ||
      !!validTargets(plan, this.store.elements()).length ||
      this.business()?.status === 'Closed' ||
      !!this.item()?.result ||
      !!this.projects.busy()
    );
  });
  readonly scope = computed(() =>
    this.item() ? planningScope(this.business()!, this.item()!) : null,
  );
  readonly binding = resource({
    params: () => ({ scope: this.scope(), model: this.store.models.model() }),
    loader: async ({ params }) => ({
      planning: await digest(JSON.stringify(params.scope)),
      model: await digest(params.model?.text ?? ''),
    }),
  });
  readonly outdated = computed(() => {
    const d = this.record();
    if (!d) return false;
    const o = origin(d),
      hash = this.binding.hasValue() ? this.binding.value() : undefined;
    return (
      o.featureId !== this.store.feature()?.id ||
      this.store.stale(this.plan()!) ||
      o.revision !== this.store.models.activeId() ||
      o.planningSha256 !== hash?.planning ||
      o.modelSha256 !== hash?.model
    );
  });
  readonly disabled = computed(() => this.locked() || this.outdated() || this.pending());
  readonly origin = origin;
  readonly response = response;
  readonly decisions = decisions;
  readonly fields = fields;
  readonly message = signal('');
  readonly pending = signal(false);
  readonly supplement = signal('');
  readonly manualText = signal('');
  readonly notes = signal('');
  readonly reviewAction = signal<Review['decision']>('Prefer');
  reset() {
    this.notes.set('');
    this.manualText.set('');
    this.message.set('');
    this.reviewAction.set('Prefer');
  }
  changeItem(id: string) {
    this.reset();
    this.itemId.set(id);
    this.supplement.set('');
  }
  inspect(hash: string) {
    this.reset();
    this.selected.set(hash);
  }

  async run(job: () => Promise<Design>) {
    if (this.pending()) return;
    const initial = this.projects.project(),
      item = this.item(),
      selected = this.record(),
      epoch = this.store.models.revision();
    this.pending.set(true);
    try {
      const result = await job();
      if (
        !initial ||
        this.store.models.revision() !== epoch ||
        this.projects.project() !== initial ||
        item !== this.item() ||
        selected !== this.record()
      )
        throw Error('Context changed. Retry with the open record.');
      this.commit(result);
    } catch (e) {
      this.message.set(e instanceof Error ? e.message : 'Could not read design.');
    } finally {
      this.pending.set(false);
    }
  }
  commit(next: Design) {
    const all = this.projects.project()?.designs ?? [];
    const updated = all.some((d) => d.request === next.request)
      ? all.map((d) => (d.request === next.request ? next : d))
      : [...all, next];
    if (!this.projects.updateDesigns(updated)) {
      this.message.set('Project busy. Retry.');
      return;
    }
    this.inspect(next.request.sha256);
    this.message.set('Planning record updated. Save project to retain changes.');
  }
  create() {
    if (this.locked()) return;
    void this.run(() =>
      prepare(
        this.projects.project()!.metadata.id,
        this.business()!,
        this.item()!,
        this.store.models.model()!,
        this.store.index()!,
        this.supplement(),
      ),
    );
  }
  download(a: JsonArtifact) {
    const url = URL.createObjectURL(a.blob);
    const anchor = document.createElement('a');
    anchor.download = a.filename;
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  importFile(file?: File) {
    const record = this.record();
    if (!file || !record) return;
    void this.run(async () =>
      validateResponse(record, await readJsonArtifact(file, file.name, 'advisory response')),
    );
  }
  manual() {
    const d = this.record();
    if (!d || this.disabled() || !this.manualText().trim()) return;
    const option = {
      id: crypto.randomUUID(),
      approach: this.manualText().trim(),
      modelReferences: [],
      ...Object.fromEntries(fields.map((k) => [k, []])),
    } as unknown as Alternative;
    this.commit({ ...d, manual: [...d.manual, option] });
  }
  review(source: string, option: Alternative) {
    const d = this.record();
    if (
      !d ||
      this.disabled() ||
      !this.notes().trim() ||
      !this.options().some((c) => c.source === source && c.option === option)
    )
      return;
    const review = {
      id: crypto.randomUUID(),
      source,
      alternative: option.id,
      decision: this.reviewAction(),
      rationale: this.notes().trim(),
    };
    this.commit({ ...d, reviews: [...d.reviews, review] });
  }
  eligible(d: Design, r: Review) {
    return (
      canLink(d, r) && !this.disabled() && !['Deferred', 'Withdrawn'].includes(this.item()!.status)
    );
  }
  incorporate(r: Review) {
    const d = this.record();
    if (d && this.eligible(d, r)) this.commit({ ...d, incorporated: [...d.incorporated, r.id] });
  }
  hasUnresolved(options: Alternative[]) {
    return options.some((option) => option.modelReferences.some((id) => this.unresolved(id)));
  }
  unresolved(id: string) {
    const d = this.record()!;
    const ctx = d.request.data['semanticContext'] as Record<string, { id: string }[]>;
    return (
      ['observedSourceFacts', 'approvedDeveloperIntent', 'otherDeclarations']
        .flatMap((k) => ctx[k] ?? [])
        .filter((v) => v.id === id).length !== 1
    );
  }
  fieldLabel(key: string) {
    return key.replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase());
  }
  save() {
    void this.projects.save(requestProjectDownload);
  }
}
