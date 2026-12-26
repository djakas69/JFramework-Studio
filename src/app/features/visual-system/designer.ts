import { RouterLink } from '@angular/router';
import { Component, computed, inject, input, output, signal, linkedSignal } from '@angular/core';

import { planningContext } from '../business-requests/planning-context';
import { PlanningStore } from '../../core/planning/planning-store';
import {
  titleOf,
  rawDeclaration,
  type Vertex,
  type Projection,
  type Connection,
} from '../../core/visual-system/projection';
import type { ScopeGraph } from '../../core/visual-system/slice';
import {
  actions,
  allowed,
  blank,
  component,
  declarations,
  kinds,
  latest,
  matchesBase,
  relationship,
  removeComponent,
  review,
  revise,
  stage,
  symmetric,
  validateContent,
  type Action,
  type Base,
  type Draft,
  designStatus,
  type Proposal,
  type ProposedLink,
  type Content,
} from '../../core/visual-system/design';
import { designBase } from '../../core/visual-system/design-storage';
import { designGraph, impact } from '../../core/visual-system/design-overlay';
import { SystemCanvas } from './system-canvas';

@Component({
  selector: 'studio-component-designer',
  imports: [RouterLink, SystemCanvas],
  templateUrl: './designer.html',
  styleUrl: './designer.scss',
})
export class ComponentDesigner {
  readonly planning = inject(PlanningStore);
  readonly projects = this.planning.projects;
  readonly models = this.planning.models;
  readonly model = input.required<Projection>();
  readonly scope = input.required<ScopeGraph>();
  readonly seed = input<string>('');
  readonly inspect = output<string>();

  readonly portfolio = computed(() => this.projects.project()?.visualDesigns ?? []);
  readonly library = computed(() => declarations(this.model()));
  readonly existing = computed(() =>
    [...this.library().values()].sort((a, b) => a.id.localeCompare(b.id)),
  );
  readonly requests = computed(() =>
    this.planning
      .requests()
      .filter((r) => !r.features.length || r.features.includes(this.model().top.id)),
  );
  readonly drafts = computed(() =>
    this.portfolio().filter((d) => d.feature === this.model().top.id),
  );
  readonly originalEdge = computed(() =>
    this.diagram().links.find(
      (e) => e.key === this.selection() && e.type !== 'Proposed relationship',
    ),
  );
  readonly current = signal('');
  readonly draft = computed(() => this.drafts().find((d) => d.id === this.current()));
  readonly base = signal<Base | null>(null);
  readonly edit = signal<Content>(blank());
  readonly selection = signal('');
  readonly proposal = computed(() => this.edit().components.find((n) => n.id === this.selection()));
  readonly link = computed(() => this.edit().relationships.find((e) => e.id === this.selection()));
  readonly found = computed(() => this.library().get(this.selection()));
  readonly request = computed(() => this.requests().find((q) => q.id === this.edit().request));
  readonly endpoints = computed(() => [
    ...this.edit().components.map((n) => ({ id: n.id, title: 'Proposed · ' + n.name })),
    ...this.existing().map((n) => ({ id: n.id, title: n.category + ' · ' + titleOf(n) })),
  ]);
  readonly report = computed(() =>
    validateContent(this.edit(), this.model(), this.projects.project()?.planning),
  );
  readonly preview = computed(() => impact(this.model(), this.edit()));
  readonly analysis = computed(() =>
    planningContext(
      this.planning.index()!,
      this.models.model()!,
      this.preview().listed.flatMap((node) => node.element ?? []),
    ),
  );
  readonly advisory = computed(() =>
    this.request()?.plan?.requiresReview && this.edit().item
      ? 'The linked plan requires separate review. Its status and decisions remain independent.'
      : '',
  );
  readonly status = designStatus;
  readonly overlay = signal(true);
  readonly diagram = computed(() =>
    this.overlay() && !this.stale()
      ? designGraph(
          this.model(),
          this.scope(),
          this.edit(),
          this.selection(),
          this.endpoint() && this.pickReference().trim() ? this.candidates() : [],
        )
      : this.scope(),
  );
  readonly highlight = computed(() => {
    const id = this.selection();
    return this.library().get(id)?.key ?? this.originalEdge()?.key ?? (id ? 'draft:' + id : '');
  });
  readonly stale = computed(() => {
    const b = this.base(),
      d = this.draft();
    return (
      !b ||
      this.models.revision() !== this.epoch() ||
      this.projects.project()?.metadata.id !== b.project ||
      !!(this.current() && (!d || !matchesBase(d, b)))
    );
  });
  readonly epoch = signal(-1);
  readonly result = signal('');
  readonly endpoint = signal<'from' | 'to' | ''>('');
  readonly expanded = signal(false);
  readonly altered = computed(() => {
    const d = this.draft();
    return JSON.stringify(this.edit()) !== JSON.stringify(d ? latest(d).content : blank());
  });
  readonly pending = signal('');
  readonly affected = computed(() =>
    this.edit().relationships.filter((e) => e.from === this.pending() || e.to === this.pending()),
  );
  readonly tab = signal<'Properties' | 'Impact' | 'Review'>('Properties');
  readonly tabs = ['Properties', 'Impact', 'Review'] as const;
  readonly kinds = kinds;
  locked(id: string) {
    return !!this.draft()?.versions.some(
      (v) =>
        v.content.components.some((n) => n.id === id) ||
        v.content.relationships.some((e) => e.id === id),
    );
  }
  rename(row: Proposal | ProposedLink, value: string) {
    const id = value.trim(),
      old = row.id;
    if (this.locked(old) || id === old) return;
    if (
      !/^[A-Za-z][A-Za-z0-9._-]{0,95}$/.test(id) ||
      this.model().top.id === id ||
      this.existing().some((v) => v.id.toLowerCase() === id.toLowerCase()) ||
      this.edit().components.some((n) => n.id.toLowerCase() === id.toLowerCase()) ||
      this.edit().relationships.some((e) => e.id.toLowerCase() === id.toLowerCase()) ||
      this.locked(id)
    ) {
      this.result.set('Choose a unique identifier beginning with a letter.');
      return;
    }
    row.id = id;
    for (const link of this.edit().relationships) {
      if (link.from === old) link.from = id;
      if (link.to === old) link.to = id;
    }
    this.changed();
    this.select(id);
  }
  readonly roles = ['from', 'to'] as const;
  readonly pickReference = signal('');

  readonly candidates = computed(() => {
    const term = this.pickReference().toLowerCase();
    return this.existing().filter((n) =>
      (n.id + ' ' + titleOf(n) + ' ' + n.category).toLowerCase().includes(term),
    );
  });
  readonly verificationGaps = computed(() => {
    const report = this.report();
    return this.preview().tests.length
      ? report.gaps
      : [...report.gaps, 'No indexed verification scenario in the bounded neighbourhood.'];
  });

  readonly ruleContext = computed(() =>
    this.existing().filter((v) => ['Business rule', 'Developer decision'].includes(v.category)),
  );

  readonly compare = JSON.stringify;
  readonly availableCount = computed(
    () => this.diagram().links.filter((e) => e.type === 'Proposed relationship').length,
  );
  readonly relatedContext = computed(() => {
    const v = this.library().get(this.selection());
    if (!v) return [];
    return [
      ...(this.model().incoming.get(v.key) ?? []),
      ...(this.model().outgoing.get(v.key) ?? []),
    ].filter((e) => e.type !== 'Visual grouping');
  });
  show(id: string) {
    return this.endpoints().find((o) => o.id === id)?.title ?? 'Unknown';
  }
  binding(id: string) {
    return this.library().get(id);
  }

  chooseRequest(id: string) {
    const c = this.edit();
    c.request = id;
    c.item = '';
    c.plan = '';
    if (!c.objective.trim()) c.objective = this.requests().find((q) => q.id === id)?.title ?? '';
    this.changed();
  }
  changeRole(e: ProposedLink, role: 'from' | 'to', value: string) {
    e[role] = value;
    if (!this.available(e).includes(e.kind)) e.kind = '';
    this.changed();
    this.endpoint.set('');
  }

  can(action: Action) {
    const d = this.draft();
    if (!d || this.stale() || this.altered() || this.projects.busy()) return false;
    const s = stage(latest(d));
    if (action === 'Approve design') return s === 'Review design' && this.report().ready;
    if (action === 'Review design') return s === 'Draft' && !this.report().errors.length;
    return s === 'Draft' || s === 'Review design';
  }
  showFull() {
    this.expanded.update((x) => !x);
  }

  readonly actions = actions;
  chooseNode(key: string) {
    const node = this.model().nodes.get(key);
    if (node?.element) this.select(node.id);
  }
  readonly latest = latest;

  readonly symmetric = symmetric;
  readonly title = titleOf;
  readonly details = [
    'inputs',
    'outputs',
    'constraints',
    'assumptions',
    'questions',
    'rationale',
  ] as const;
  readonly edgeFields = ['meaning', 'rationale', 'constraints', 'questions'] as const;
  readonly notes = ['exclusions', 'questions', 'decisions', 'verification'] as const;
  readonly labels = {
    inputs: 'Inputs',
    outputs: 'Outputs',
    constraints: 'Constraints',
    assumptions: 'Unconfirmed assumptions',
    questions: 'Open questions',
    rationale: 'Rationale',
    meaning: 'Intended meaning',
    exclusions: 'Explicit exclusions',
    decisions: 'Technical decisions and dispositions',
    verification: 'Verification considerations',
  };
  developer = '';
  reason = '';
  reference = '';
  private started = false;
  async begin() {
    const project = this.projects.project();
    if (!project || (this.started && !this.stale())) return;
    if (
      this.started &&
      this.altered() &&
      !confirm('Discard unsaved form edits and switch model context?')
    )
      return;
    const revision = this.models.revision();
    try {
      const b = await designBase(project.metadata.id, this.models.session());
      if (revision !== this.models.revision() || this.projects.project() !== project)
        throw Error('Project changed. Enter Design Mode again.');
      this.started = true;
      this.epoch.set(revision);
      this.base.set(b);
      const current = [...this.drafts()].reverse().find((d) => matchesBase(d, b));
      this.load(current?.id ?? '', true);
    } catch (e) {
      this.result.set(String(e));
    }
  }
  load(id: string, confirmed = false) {
    if (!confirmed && this.altered() && !confirm('Discard unsaved form edits?')) return;
    const d = this.drafts().find((x) => x.id === id);
    if (id && !d) {
      this.result.set('The selected draft is no longer available.');
      return;
    }
    this.current.set(id);
    this.edit.set(d ? structuredClone(latest(d).content) : blank());
    this.pickReference.set('');
    this.overlay.set(true);
    this.selection.set('');
    this.endpoint.set('');
    this.result.set('');
    this.pending.set('');
    this.tab.set('Properties');
    this.reason = '';
    this.reference = this.library().has(this.seed()) ? this.seed() : '';
    this.developer = '';
  }
  changed() {
    this.edit.update((c) => ({ ...c }));
    this.result.set('');
  }
  available(e: ProposedLink) {
    return allowed(this.edit(), this.library(), e.from, e.to);
  }
  select(id: string) {
    this.selection.set(id);
    this.pending.set('');
    this.endpoint.set('');
    this.tab.set('Properties');
    this.overlay.set(true);
    this.result.set('');
  }
  pick(key: string) {
    const n = this.diagram().nodes.find((v) => v.key === key),
      edge = this.diagram().links.find((e) => e.key === key);
    const role = this.endpoint(),
      link = this.link();
    if (role && link) {
      if (!n || (!n.proposal && this.library().get(n.id) !== n)) {
        this.result.set('Choose a proposed component or a unique current declaration.');
        return;
      }
      this.changeRole(link, role, n.id);
      return;
    }
    if (edge?.type === 'Proposed relationship') this.select(edge.path);
    else if (edge) this.select(edge.key);
    else if (n?.proposal || (n && this.library().get(n.id) === n)) this.select(n.id);
    else this.result.set('View-only context. Explore this scope in Explorer Mode.');
  }
  add() {
    const n = component();
    const candidate = this.found()?.id ?? this.seed();
    if (this.library().has(candidate)) n.references = [candidate];
    this.edit().components.push(n);
    this.changed();
    this.select(n.id);
  }
  connect() {
    const link = relationship();
    if (this.proposal() || this.found()) link.from = this.selection();
    this.edit().relationships.push(link);
    this.changed();
    this.select(link.id);
  }
  attach(n: Proposal) {
    if (!this.library().has(this.reference) || n.references.includes(this.reference)) return;
    n.references = [...n.references, this.reference];
    this.changed();
  }
  detach(n: Proposal, id: string) {
    n.references = n.references.filter((x) => x !== id);
    this.changed();
  }
  remove(id: string, confirm = false) {
    if (this.edit().components.some((n) => n.id === id)) {
      this.pending.set(id);
      if (this.affected().length && !confirm) return;
      this.edit.set(removeComponent(this.edit(), id, confirm));
    } else
      this.edit.update((c) => ({
        ...c,
        relationships: c.relationships.filter((r) => r.id !== id),
      }));
    this.select('');
  }
  go(id: string) {
    const v = this.library().get(id);
    if (v) this.inspect.emit(v.key);
  }
  original(v: Vertex) {
    return rawDeclaration(this.models.model()!, v);
  }
  describe(key: string) {
    return this.model().nodes.get(key)?.id ?? 'Unresolved';
  }
  save() {
    try {
      if (this.stale()) throw Error('Choose a new draft on the current revision.');
      const d = revise(this.draft(), this.base()!, this.edit(), this.report());
      this.commit(d);
      this.result.set('Draft saved to workspace. Save Project to keep a portable copy.');
    } catch (e) {
      this.result.set(String(e));
    }
  }
  private commit(d: Draft) {
    const previous = this.portfolio();
    if (
      !this.projects.updateVisualDesigns(
        previous.some((row) => row.id === d.id)
          ? previous.map((r) => (r.id === d.id ? d : r))
          : [...previous, d],
      )
    )
      throw Error('Project busy or closed.');
    this.current.set(d.id);
    this.reason = '';
  }
  async record(action: Action) {
    try {
      const d = this.draft();
      if (!d || this.stale() || this.altered())
        throw Error('Save the current version on a valid base first.');
      const updated = await review(
        d,
        this.base()!,
        this.report(),
        action,
        this.developer,
        this.reason,
      );
      if (this.stale() || this.altered() || this.draft() !== d || !this.can(action))
        throw Error('The review context changed. Check this version again.');
      this.commit(updated);
      this.result.set(action + ' recorded. Save Project to preserve the review.');
    } catch (e) {
      this.result.set(String(e));
    }
  }
}
