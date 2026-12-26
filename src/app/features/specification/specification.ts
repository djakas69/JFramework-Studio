import { visualScope } from '../../core/specification/visual-input';
import { designStatus, latest as lastEdition } from '../../core/visual-system/design';
import { Component, computed, inject, signal, resource } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { JsonPipe } from '@angular/common';
import { PlanningStore } from '../../core/planning/planning-store';
import {
  emptyScope,
  current,
  elements,
  selectedContext,
  type Context,
  type Scope,
} from '../../core/specification/prepare';
import {
  draft,
  decide,
  exportFile,
  validateCurrent,
  latest,
  status,
  type Edition,
  type Purpose,
} from '../../core/specification/records';
import { requestProjectDownload } from '../../shared/project-download';

@Component({
  imports: [RouterLink, JsonPipe],
  templateUrl: './specification.html',
  styleUrl: './specification.scss',
})
export class SpecificationDesigner {
  readonly store = inject(PlanningStore);
  readonly projects = this.store.projects;
  readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly context = computed<Context | undefined>(() => {
    const project = this.projects.project();
    const model = this.store.models.session();
    return project && model.active
      ? {
          projectId: project.metadata.id,
          model,
          planning: project.planning,
          designs: project.designs,
          visualDesigns: project.visualDesigns,
        }
      : undefined;
  });
  readonly requests = computed(() => this.store.requests().filter((b) => b.plan?.items.length));
  readonly available = computed(() =>
    this.context() ? elements(current(this.context()!).model) : [],
  );
  readonly history = computed(() => this.projects.project()?.specifications ?? []);
  readonly key = signal('');
  readonly record = computed(() => this.history().find((e) => e.sha256 === this.key()));
  readonly scope = signal<Scope>(this.initialScope());
  readonly designStatus = designStatus;
  readonly lastEdition = lastEdition;
  readonly origins = computed(() => this.context()?.visualDesigns ?? []);
  readonly origin = computed(() => this.origins().find((d) => d.id === this.scope().visual?.id));
  useDesign(id: string) {
    this.inspect('');
    if (!id) {
      this.scope.set(emptyScope());
      return;
    }
    const d = this.origins().find((x) => x.id === id);
    if (!d) return;
    const saved = [...this.history()].reverse().find((e) => e.content.scope.visual?.id === id);
    if (saved?.content.scope.visual?.version === lastEdition(d).version) this.inspect(saved.sha256);
    else this.scope.set(visualScope(d, lastEdition(d)));
  }
  private initialScope(): Scope {
    const request = this.requests().find(
      (b) =>
        b.id === this.query.get('request') &&
        b.plan?.id === this.query.get('plan') &&
        this.query.get('project') === this.context()?.projectId,
    );
    const item = this.query.get('item');
    return {
      ...emptyScope(),
      requestId: request?.id ?? '',
      items: request?.plan?.items.filter((i) => !item || item === i.id).map((i) => i.id) ?? [],
    };
  }
  readonly business = computed(() => this.requests().find((b) => b.id === this.scope().requestId));
  readonly groups = computed(() => {
    type Finding = Edition['content']['findings'][number];
    type Group = Pick<Finding, 'area' | 'state'> & { rows: Finding[] };
    const groups = new Map<string, Group>();
    for (const f of this.record()?.content.findings ?? []) {
      const key = f.state + ' · ' + f.area;
      const group = groups.get(key) ?? { area: f.area, state: f.state, rows: [] };
      group.rows.push(f);
      groups.set(key, group);
    }
    const order = ['Blocking', 'Unknown', 'Advisory', 'Satisfied'];
    return [...groups.values()].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  });
  readonly changed = computed(
    () =>
      !!this.record() &&
      JSON.stringify(this.record()?.content.scope) !== JSON.stringify(this.scope()),
  );
  readonly freshness = resource({
    params: () => ({ context: this.context(), edition: this.record(), history: this.history() }),
    loader: async ({ params: p }) => {
      if (!p.context || !p.edition) return false;
      try {
        await validateCurrent(p.context, p.history, p.edition);
        return true;
      } catch {
        return false;
      }
    },
  });
  readonly stale = computed(() => !this.freshness.hasValue() || !this.freshness.value());
  readonly label = computed(() => (this.record() ? status(this.record()!, this.stale()) : 'Draft'));
  readonly actor = signal('');
  readonly rationale = signal('');
  readonly message = signal('');
  readonly busy = signal(false);
  readonly blocked = computed(() => this.busy() || !!this.projects.busy());
  readonly locked = computed(
    () =>
      this.blocked() ||
      this.stale() ||
      this.changed() ||
      !this.record()?.content.ready ||
      !this.actor().trim() ||
      !this.rationale().trim(),
  );
  readonly canExport = computed(
    () => !this.blocked() && !this.stale() && !this.changed() && !!this.record()?.authorization,
  );
  readonly revisions = computed(() =>
    this.history().map((e) => ({
      e,
      label: e.id + ' · v' + e.version + ' · R' + e.content.baseRevision,
    })),
  );
  readonly dependencies = computed(() => {
    try {
      return selectedContext(this.context()!, this.scope()).dependencies;
    } catch {
      return [];
    }
  });
  sourceFor(id: string) {
    const content = this.record()?.content;
    return (
      content?.designs.find((d) => [d.review.id, d.origin.designId].includes(id))?.origin.itemId ??
      id
    );
  }
  routeFor(area: string, source: string) {
    const item = this.record()?.content.proposals?.plan.items.find((i) => i.id === source);
    if (area === 'Technical decision' && this.record()?.content.proposals)
      return '/solution-designer';
    if (area.toLowerCase().includes('verification')) return '/verification';
    if (area === 'Governing decision' || area === 'Decision status') return '/developer-intent';
    if (area === 'Dependencies') return '/dependencies';
    if (item?.operation.includes('workflow')) return '/workflow-designer';
    if (item?.operation.includes('rule')) return '/feature-designer';
    return this.record()?.content.declarations.some((e) => e.id === source)
      ? '/model-explorer'
      : '/business-requests';
  }
  readonly links = [
    ['Business Requests', '/business-requests'],
    ['Change Planning', '/business-requests'],
    ['Solution Designer', '/solution-designer'],
    ['Developer Intent', '/developer-intent'],
    ['Feature Designer', '/feature-designer'],
    ['Workflow Designer', '/workflow-designer'],
    ['Functional Verification', '/verification'],
    ['Model Explorer', '/model-explorer'],
    ['Reference Explorer', '/dependencies'],
  ];
  constructor() {
    if (this.query.get('visual') && this.query.get('project') === this.context()?.projectId) {
      this.useDesign(this.query.get('visual')!);
      return;
    }
    const latestForItem = [...this.history()]
      .reverse()
      .find(
        (e) =>
          (!this.query.get('request') || e.content.scope.requestId === this.scope().requestId) &&
          (!this.query.get('item') || e.content.scope.items.includes(this.query.get('item')!)),
      );
    this.inspect(latestForItem?.sha256 ?? '');
  }
  inspect(hash: string) {
    this.key.set(hash);
    const edition = this.record();
    if (edition) this.scope.set(structuredClone(edition.content.scope));
    this.rationale.set('');
    this.message.set('');
  }
  setRequest(requestId: string) {
    this.scope.set({
      ...emptyScope(),
      requestId,
      items:
        this.requests()
          .find((b) => b.id === requestId)
          ?.plan?.items.map((i) => i.id) ?? [],
    });
    this.inspect('');
  }
  selectItems(all: boolean) {
    const rows = this.business()?.plan?.items ?? [];
    this.patch({ items: all ? rows.map((row) => row.id) : [] });
  }
  toggle(key: 'items' | 'elements', id: string) {
    const rows = this.scope()[key];
    this.patch({ [key]: rows.includes(id) ? rows.filter((x) => x !== id) : [...rows, id] });
  }
  patch(change: Partial<Scope>) {
    this.scope.update((s) => ({ ...s, ...change }));
  }
  params(id?: string) {
    const content = this.record()?.content;
    id = this.sourceFor(id ?? '');
    const element = content?.declarations.find((e) => e.id === id);
    return {
      project: this.context()?.projectId,
      request: content?.scope.requestId,
      plan: content?.proposals?.plan.id,
      item:
        content?.proposals?.plan.items.some((i) => i.id === id) ||
        content?.proposals?.dependencies.some((i) => i.id === id)
          ? id
          : content?.scope.items[0],
      element: element?.offset,
      node: element?.node,
      revision: this.store.models.revision(),
      modified: this.business()?.modified,
    };
  }
  async run(
    job: (
      ctx: Context,
      previous?: Edition,
    ) => Promise<{ record: Edition; text?: string; append?: boolean }>,
  ) {
    const ctx = this.context(),
      before = this.record(),
      history = this.history(),
      scope = this.scope();
    if (!ctx || this.blocked()) return;
    if (this.key() && !before) {
      this.message.set('Select a record from this workspace.');
      return;
    }
    this.busy.set(true);
    try {
      const result = await job(ctx, before);
      if (
        this.context() !== ctx ||
        this.history() !== history ||
        this.record() !== before ||
        this.scope() !== scope
      )
        throw Error('Context changed. Retry.');
      const next = result.record;
      const rows = result.append
        ? [...history, next]
        : history.map((e) => (e === before ? next : e));
      if (!this.projects.updateSpecifications(rows)) throw Error('Workspace busy.');
      this.inspect(next.sha256);
      if (result.text) {
        const link = document.createElement('a');
        const url = URL.createObjectURL(new Blob([result.text], { type: 'application/json' }));
        link.href = url;
        link.download =
          next.id + '.v' + next.version + '.' + next.exports.at(-1)!.purpose + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      }
      this.message.set('Updated specification history. Save Project to keep changes.');
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'Cannot complete operation.');
    } finally {
      this.busy.set(false);
    }
  }
  generate() {
    void this.run(async (ctx, previous) => ({
      record: await draft(ctx, this.scope(), this.history(), previous),
      append: true,
    }));
  }
  sign(action: 'review' | 'authorize' | 'return') {
    if (this.blocked() || this.stale() || this.changed() || (action !== 'return' && this.locked()))
      return;
    void this.run(async (ctx, e) => ({
      record: await decide(ctx, this.history(), e!, action, this.actor(), this.rationale()),
    }));
  }
  exportAs(purpose: Purpose) {
    if (!this.record() || this.changed() || (purpose === 'authorized' && !this.canExport())) return;
    void this.run((ctx, e) => exportFile(ctx, this.history(), e!, purpose));
  }
  save() {
    void this.projects.save(requestProjectDownload);
  }
}
