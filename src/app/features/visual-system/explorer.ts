import { designBase } from '../../core/visual-system/design-storage';
import { designStatus, latest, matchesBase } from '../../core/visual-system/design';
import { ComponentDesigner } from './designer';
import { JsonPipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  resource,
  signal,
  linkedSignal,
  Injectable,
  viewChild,
} from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { PlanningStore } from '../../core/planning/planning-store';
import { linkKey } from '../../core/planning/change-plan';
import { linkedModelOffset } from '../../core/model/model-link';
import { modelProperty as modelField, workflowText } from '../../core/model/workflow-model';
import { readableStatus } from '../../core/model/model-presentation';
import { origin } from '../../core/solution-design/design';
import { ModelEvidenceLinks } from '../model-explorer/model-evidence-links';
import {
  directed,
  projectSystem,
  views,
  types,
  authorities,
  titleOf,
  keyFor,
  rawDeclaration,
  evidenceAt,
  adjacent,
  type Vertex,
  type Projection,
  type Connection,
  type Perspective,
} from '../../core/visual-system/projection';
import { fits, preset, scopeGraph, type Lens } from '../../core/visual-system/slice';
import { SystemCanvas, type Camera } from './system-canvas';

interface Frame {
  scope: string;
  selection: string;
  lens: Lens;
  page: number;
  camera?: Camera;
}
function frame(p: Projection, scope = p.root, lens = preset(p)): Frame {
  return { scope, selection: scope === p.root ? '' : scope, page: 0, lens };
}
// View history is session-only. No graph state is written into the project manifest.
@Injectable({ providedIn: 'root' })
export class ExplorerMemory {
  epoch = -1;
  project = '';
  stack: Frame[] = [];
}
@Component({
  imports: [ComponentDesigner, RouterLink, JsonPipe, SystemCanvas, ModelEvidenceLinks],
  templateUrl: './explorer.html',
  styleUrl: './explorer.scss',
})
export class VisualSystemExplorer {
  readonly store = inject(PlanningStore);
  readonly models = this.store.models;
  readonly project = this.store.projects.project;
  readonly featureDesigns = computed(() => {
    const project = this.project(),
      feature = this.store.feature();
    return (
      project?.visualDesigns?.filter(
        (d) => d.project === project.metadata.id && d.feature === feature?.id,
      ) ?? []
    );
  });
  private readonly workingBase = resource({
    params: () =>
      this.featureDesigns().length
        ? { project: this.project()!.metadata.id, session: this.models.session() }
        : undefined,
    loader: ({ params }) => designBase(params.project, params.session),
  });
  readonly savedDesigns = computed(() => {
    const base = this.workingBase.hasValue() ? this.workingBase.value() : undefined;
    return this.featureDesigns().map((d) => {
      const v = latest(d);
      const scope =
        d.revision !== this.models.activeId()
          ? d.revision < (this.models.activeId() ?? 0)
            ? 'Earlier revision'
            : 'Other revision'
          : base
            ? matchesBase(d, base)
              ? 'Current revision'
              : 'Different base'
            : this.workingBase.isLoading()
              ? 'Checking base'
              : 'Base unavailable';
      return {
        id: d.id,
        revision: d.revision,
        objective: v.content.objective,
        version: v.version,
        status: designStatus(v),
        scope,
      };
    });
  });
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly memory = inject(ExplorerMemory);
  readonly graph = computed(() => {
    const model = this.models.model(),
      index = this.store.index();
    return model && index ? projectSystem(model, index) : undefined;
  });
  readonly stack = linkedSignal<Frame[]>(() => {
    const p = this.graph(),
      epoch = this.models.revision(),
      project = this.project()?.metadata.id ?? '';
    if (!p) return [];
    const offset = linkedModelOffset(this.query, epoch, 'element');
    if (offset !== null && p.nodes.has('n' + offset)) return [frame(p), frame(p, 'n' + offset)];
    return this.memory.epoch === epoch &&
      this.memory.project === project &&
      this.memory.stack.length
      ? this.memory.stack
      : [frame(p)];
  });
  readonly state = computed(() => this.stack().at(-1)!);
  readonly lens = computed(() => this.state().lens);
  readonly boundary = computed(
    () => {
      const { scope, lens, page } = this.state();
      return { scope, lens, page };
    },
    { equal: (a, b) => a.scope === b.scope && a.lens === b.lens && a.page === b.page },
  );
  readonly scope = computed(() => {
    const { scope, lens, page } = this.boundary();
    return scopeGraph(this.graph()!, scope, lens, page);
  });
  readonly selected = computed(() =>
    this.graph()?.nodes.get(this.state()?.selection || this.state()?.scope || ''),
  );
  readonly edge = computed(() =>
    this.graph() && this.state()
      ? this.scope().links.find((e) => e.key === this.state().selection)
      : undefined,
  );
  readonly evidence = computed(() => (this.selected() ? evidenceAt(this.selected()!) : []));
  readonly declaration = computed(() =>
    this.selected() && this.models.model()
      ? rawDeclaration(this.models.model()!, this.selected()!)
      : '',
  );
  readonly connected = computed(() => {
    const p = this.graph(),
      v = this.selected();
    if (!p || !v) return [];
    const extra = this.scope().links.filter(
      (e) => e.type === 'Computed dependency' && (e.source === v.key || e.target === v.key),
    );
    return [...new Set([...adjacent(p, v.key), ...extra])].filter(
      (e) => e.type !== 'Visual grouping',
    );
  });
  readonly connectionLimit = linkedSignal(() => {
    this.selected();
    return 30;
  });
  readonly trace = computed(() => {
    const p = this.graph(),
      v = this.selected();
    if (!p || !v?.element) return [];
    const linked = new Map<string, Vertex>();
    const work = [v];
    // Follow only declarations or the reverse basis of a scenario, never name similarity.
    for (const row of work) {
      if (!row.element) continue;
      for (const edge of adjacent(p, row.key)) {
        if (edge.type !== 'Semantic reference') continue;
        const target = this.vertex(edge.source === row.key ? edge.target : edge.source);
        if (linked.has(target.key) || target === v || !target.element) continue;
        if (
          [
            'Business rule',
            'Developer decision',
            'Verification test',
            'Technical finding',
          ].includes(target.category)
        ) {
          linked.set(target.key, target);
          if (target.category === 'Business rule') work.push(target);
        }
      }
    }
    const governing = workflowText(modelField(v.node, 'governingDecision'), 'decisionId');
    const rev = modelField(modelField(v.node, 'governingDecision'), 'revision')?.value;
    return [...linked.values()].map((row) => ({
      row,
      qualification:
        row.category === 'Verification test'
          ? 'Declared verification · execution not inferred'
          : row.id === governing && row.element?.revision === rev
            ? 'Governing decision reference'
            : 'Related by reference · check original scope',
    }));
  });
  readonly plans = computed(() => {
    const vertex = this.selected();
    if (!vertex?.element) return [];
    const offset = vertex.element.identityOffset;
    return this.store.requests().flatMap((b) => {
      const plan = b.plan;
      if (!plan) return [];
      const bound = (ref: (typeof plan.selected)[number]) =>
        this.store.elements().get(linkKey(ref))?.identityOffset === offset;
      const hits = plan.items.filter((i) => i.target && bound(i.target));
      if (!plan.selected.some(bound) && !hits.length) return [];
      const matches = hits.length ? hits : [undefined];
      return matches.map((item) => ({
        business: b,
        plan,
        item,
        params: {
          project: this.project()?.metadata.id,
          request: b.id,
          plan: plan.id,
          item: item?.id,
          modified: b.modified,
          revision: this.models.revision(),
        },
        designs: (this.project()?.designs ?? []).filter(
          (d) => origin(d).planId === plan.id && (!item || origin(d).itemId === item.id),
        ).length,
      }));
    });
  });
  readonly additional = computed(() =>
    this.selected()?.element
      ? [...this.store.index()!.outgoing(this.selected()!.element!)].filter(
          (r) => r.kind !== 'semantic',
        )
      : [],
  );
  readonly scopeCount = computed(
    () =>
      [...(this.graph()?.nodes.values() ?? [])].filter((n) => n.element && fits(n, this.lens()))
        .length,
  );
  readonly designing = signal(false);
  readonly designer = viewChild(ComponentDesigner);
  constructor() {
    const id = this.query.get('visual');
    if (
      id &&
      this.query.get('project') === this.project()?.metadata.id &&
      this.featureDesigns().some((d) => d.id === id)
    ) {
      this.designing.set(true);
      this.resumeDesign(id);
    }
  }
  private async resumeDesign(id: string) {
    await Promise.resolve();
    const editor = this.designer();
    if (editor) {
      await editor.begin();
      editor.load(id, true);
    }
  }
  enterDesign() {
    this.designing.set(true);
    this.expanded.set(false);
    this.designer()?.begin();
  }
  inspectDesign(key: string) {
    this.designing.set(false);
    if (!this.scope().nodes.some((v) => v.key === key)) this.drill(key);
    this.pick(key);
  }
  readonly canvas = viewChild(SystemCanvas);
  readonly expanded = signal(false);
  readonly options = views;
  readonly kinds = types;
  readonly authorities = authorities;
  readonly readable = readableStatus;
  readonly title = titleOf;
  readonly summary = computed(() => this.store.index()?.summary);
  readonly links = [
    ['Model Explorer', '/model-explorer'],
    ['Reference Explorer', '/dependencies'],
    ['Dependency Graph', '/dependencies/graph'],
    ['Change Impact Analysis', '/dependencies/impact'],
    ['Feature Designer', '/feature-designer'],
    ['Developer Intent', '/developer-intent'],
    ['Functional Verification', '/verification'],
  ];
  readonly context = computed(() => {
    const current = this.selected(),
      edge = this.edge();
    const v =
      current?.element ??
      edge?.declaration ??
      (edge ? this.vertex(edge.source).element : undefined);
    return {
      element: v?.identityOffset,
      node: edge?.reference?.offset ?? v?.node.offset,
      revision: this.models.revision(),
    };
  });
  readonly workflow = computed(() => {
    const v = this.selected(),
      p = this.graph();
    if (!p || !v?.element) return;
    if (v.category === 'Workflow') return v;
    return p.groups.get('Workflow')?.find((w) => v.path.startsWith(w.path + '['));
  });
  readonly filterCount = computed(
    () =>
      this.lens().categories.length +
      ' of ' +
      this.graph()!.categories.length +
      ' categories · ' +
      this.lens().relations.length +
      ' of ' +
      types.length +
      ' link types',
  );
  readonly alerts = computed(() => [...this.graph()!.nodes.values()].filter((n) => n.diagnostic));
  readonly pageRows = computed(() => this.scope().shown);
  vertex(key: string) {
    return this.graph()!.nodes.get(key)!;
  }
  readonly directed = directed;
  direction(e: Connection, key: string) {
    if (!directed(e)) return 'Undirected';
    return e.source === key ? 'Outgoing' : 'Incoming';
  }
  opposite(e: Connection, key: string) {
    return this.vertex(e.source === key ? e.target : e.source);
  }
  attached(id: string) {
    return this.scope().links.some((e) => e.key === id);
  }
  private persist(rows: Frame[]) {
    this.stack.set(rows);
    this.memory.stack = rows;
    this.memory.epoch = this.models.revision();
    this.memory.project = this.project()?.metadata.id ?? '';
  }
  private update(change: Partial<Frame>) {
    this.persist([...this.stack().slice(0, -1), { ...this.state(), ...change }]);
  }
  camera(value: Camera) {
    // Keep camera updates out of the reactive projection.
    const state = this.stack().at(-1);
    if (state) {
      state.camera = value;
      this.memory.stack = this.stack();
      this.memory.epoch = this.models.revision();
      this.memory.project = this.project()?.metadata.id ?? '';
    }
  }
  pick(key: string) {
    const e = this.scope().links.find((r) => r.key === key);
    if (!e && !this.scope().nodes.some((v) => v.key === key)) return;
    this.update({ selection: key });
  }
  drill(key: string) {
    const p = this.graph()!;
    if (!p.nodes.has(key)) return;
    const before = this.stack().findIndex((s) => s.scope === key);
    if (before >= 0) {
      this.back(before);
      return;
    }
    const lens = { ...this.lens(), query: '' };
    this.persist([...this.stack(), frame(p, key, lens)]);
  }
  back(i: number) {
    if (i < 0 || i >= this.stack().length) return;
    this.persist(this.stack().slice(0, i + 1));
  }
  searchFeature() {
    const p = this.graph()!;
    this.persist([frame(p, p.root, this.lens())]);
  }
  root() {
    this.persist([frame(this.graph()!)]);
  }
  setLens(patch: Partial<Lens>) {
    this.update({
      page: 0,
      lens: { ...this.lens(), ...patch },
      selection: '',
      camera: undefined,
    });
  }
  perspective(view: Perspective) {
    this.persist([frame(this.graph()!, this.graph()!.root, preset(this.graph()!, view))]);
  }
  toggle(key: 'categories' | 'relations' | 'origins', value: string) {
    const set = new Set<string>(this.lens()[key]);
    if (set.has(value)) set.delete(value);
    else set.add(value);
    this.setLens({ [key]: [...set] });
  }
  page(delta: number) {
    this.update({
      page: Math.max(0, Math.min(this.scope().pages - 1, this.state().page + delta)),
      camera: undefined,
      selection: '',
    });
  }
  all() {
    this.setLens({ ...preset(this.graph()!), indirect: true });
  }
  reset() {
    this.setLens(preset(this.graph()!, this.lens().view));
  }
}
