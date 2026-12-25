import { VisualSystemExplorer } from '../../features/visual-system/explorer';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { webcrypto, createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, it, vi, expect } from 'vitest';
import { inspectModel } from '../model/model-import';
import { buildSemanticIndex } from '../model/semantic-index';
import { ProjectWorkspaceStore } from '../project/project-workspace-store';
import {
  writeProjectPackage,
  readProjectPackage,
  type ProjectDownload,
} from '../project/project-package';
import { projectSystem } from './projection';
import { scopeGraph, preset } from './slice';
import { designGraph, impact } from './design-overlay';
import { designBase } from './design-storage';
import {
  actions,
  allowed,
  blank,
  component,
  declarations,
  latest,
  matchesBase,
  designDigest,
  relationship,
  removeComponent,
  review,
  revise,
  stage,
  validateContent,
  type Draft,
  type Content,
  type Base,
  type Action,
} from './design';

const source = JSON.stringify({
  featureScope: { identifier: 'SYN-022', name: 'Synthetic catalog' },
  businessRules: [{ id: 'LIMIT', statement: 'A maximum of three titles per request.' }],
  behaviourModel: {
    workflows: [
      { id: 'LIST', name: 'List titles', businessRuleIds: ['LIMIT'], steps: [{ id: 'STEP-1' }] },
    ],
  },
  developerIntent: {
    decisions: [{ id: 'D-1', title: 'Limit titles', status: 'Approved', revision: 1 }],
  },
  functionalVerificationModel: { scenarios: [{ id: 'CHECK', status: 'proposedNotExecuted' }] },
});
const loaded = inspectModel({ name: 'catalog.json', size: source.length, lastModified: 0 }, source);
if (!('model' in loaded)) throw Error('Synthetic model invalid');
const model = loaded.model;
const index = buildSemanticIndex(model);
const graph = projectSystem(model, index);
const original = scopeGraph(graph, graph.root, preset(graph));
const base: Base = {
  project: 'PRJ-synthetic',
  revision: 1,
  feature: 'SYN-022',
  digest: 'a'.repeat(64),
};
const report = (c: Content) => validateContent(c, graph);

function complete(): Content {
  const item = {
    ...component(),
    name: 'TitleSelector',
    kind: 'User interface' as const,
    purpose: 'Choose catalog titles.',
    inputs: 'Title list',
    outputs: 'Selected identifiers',
    constraints: 'Three titles maximum.',
    rationale: 'Bound the catalog selection.',
    references: ['LIMIT'],
  };
  const link = {
    ...relationship(),
    from: 'LIST',
    to: item.id,
    kind: 'Depends on' as const,
    meaning: 'Proposed choice of displayed titles',
    constraints: 'Three titles',
    rationale: 'Limit selection to displayed titles.',
  };
  return {
    ...blank(),
    objective: 'Synthetic catalog selection',
    decisions: 'Validate locally before accepting selections.',
    verification: 'Check zero, three and four selections.',
    components: [item],
    relationships: [link],
  };
}
function make(c = complete(), b = base) {
  return revise(undefined, b, c, report(c));
}
function decide(d: Draft, action: Action, b: Base = base) {
  return review(
    d,
    b,
    report(latest(d).content),
    action,
    'Synthetic reviewer',
    'Reviewed selection boundaries.',
  );
}
const reviewed = async (d: Draft) =>
  decide(d, 'Review design', {
    project: d.project,
    feature: d.feature,
    revision: d.revision,
    digest: d.digest,
  });
const confirmed = async (d: Draft) => decide(await reviewed(d), 'Approve design', d);
beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());
describe('Synthetic feature · visual component proposals', () => {
  it('generates stable noncolliding identities and captures separate snapshots', () => {
    const c = complete(),
      d = make(c);
    const id = c.components[0]!.id;
    c.components[0]!.name = 'Revised';
    const next = revise(d, base, c, report(c));
    expect(latest(d).content.components[0]!.name).toBe('TitleSelector');
    expect(latest(next).content.components[0]!.id).toBe(id);
    expect(latest(next).version).toBe(2);
    expect(make().id).not.toBe(d.id);
  });
  it('keeps reference-only overlays out of Explorer Mode and global dependencies', () => {
    const c = complete(),
      before = [...graph.links],
      text = model.text;
    const view = designGraph(graph, original, c, '');
    expect(view.nodes.filter((n) => n.proposal)).toHaveLength(1);
    expect(view.links.find((e) => e.type === 'Proposed relationship')?.source).toBe(
      declarations(graph).get('LIST')!.key,
    );
    expect(original.nodes.some((n) => n.proposal)).toBe(false);
    expect([...graph.links]).toEqual(before);
    expect(model.text).toBe(text);
    expect(index.elements.some((n) => n.identifier === c.components[0]!.id)).toBe(false);
  });
  it('retains existing authority and separates computed impact from declarations', () => {
    const c = complete(),
      before = index.summary;
    const context = impact(graph, c);
    expect(context.listed.map((n) => n.id).sort()).toEqual(['LIMIT', 'LIST']);
    expect(context.facts.some((e) => e.type === 'Semantic reference')).toBe(true);
    expect(context.rules.some((v) => v.id === 'LIMIT')).toBe(true);
    expect(context.computed.every((e) => e.type === 'Computed dependency')).toBe(true);
    expect(index.summary).toEqual(before);
    expect(model.text).toBe(source);
  });
  it('accepts either orientation and requires a proposal endpoint', () => {
    const c = complete(),
      e = c.relationships[0]!;
    [e.from, e.to] = [e.to, e.from];
    expect(report(c).errors).toEqual([]);
    const display = designGraph(graph, original, c, e.id).links[0]!;
    expect(display.target).toBe(declarations(graph).get('LIST')!.key);
    e.from = 'LIMIT';
    expect(report(c).errors.length).toBeGreaterThan(0);
    e.from = 'MISSING';
    expect(report(c).errors.length).toBeGreaterThan(0);
    e.from = e.to;
    expect(report(c).errors.length).toBeGreaterThan(0);
  });
  it('separates prospective endpoint selection from inferred predicates', () => {
    const c = complete(),
      link = c.relationships[0]!;
    link.kind = '';
    link.meaning = '';
    expect(
      designGraph(graph, original, c, link.id).links.some(
        (e) => e.type === 'Proposed relationship',
      ),
    ).toBe(false);
    expect(report(c).errors.length).toBeGreaterThan(0);
  });
  it('supports visually selectable declaration pins and never turns grouping portals into endpoints', () => {
    const c = complete(),
      v = declarations(graph).get('LIMIT')!;
    const scoped = designGraph(graph, original, c, '', [v]);
    expect(scoped.nodes).toContain(v);
    const group = original.nodes.find((v) => v.group)!;
    expect(allowed(c, declarations(graph), c.components[0]!.id, group.id)).toHaveLength(0);
    expect(allowed(c, declarations(graph), c.components[0]!.id, graph.top.id)).toHaveLength(0);
  });
  it('rejects inappropriate predicates, duplicated declarations, links and unresolved planning references', () => {
    const c = complete(),
      n = c.components[0]!,
      e = c.relationships[0]!;
    expect(allowed(c, declarations(graph), n.id, 'LIMIT')).not.toContain('Invokes');
    e.kind = 'Invokes';
    e.to = 'LIMIT';
    e.from = n.id;
    expect(report(c).errors.length).toBeGreaterThan(0);
    e.kind = 'Depends on';
    c.relationships.push({ ...e, id: relationship().id });
    expect(report(c).errors.join()).toContain('Duplicate');
    c.relationships.pop();
    n.references = ['MISSING'];
    expect(() => make(c)).toThrow();
    n.references = ['LIMIT'];
    c.request = 'MISSING';
    expect(() => make(c)).toThrow();
    c.request = '';
    c.item = 'MISSING';
    expect(() => make(c)).toThrow();
  });
  it('makes unresolved component and relationship assumptions visible', () => {
    const c = complete();
    c.components[0]!.assumptions = 'Assume a new cache';
    c.relationships[0]!.questions = 'Is this message ordered?';
    const check = report(c);
    expect(check.questions.join()).toContain('Assume a new cache');
    expect(check.questions.join()).toContain('Is this message ordered?');
    expect(check.ready).toBe(false);
  });
  it('requires exact feature and planning references without changing the plan', () => {
    const c = complete();
    c.request = 'REQ';
    c.plan = 'PLAN';
    c.item = 'ITEM';
    const planning = {
      version: '0.1',
      projectId: base.project,
      requests: [
        {
          id: 'REQ',
          features: [graph.top.id],
          plan: { feature: graph.top.id, id: 'PLAN', items: [{ id: 'ITEM' }] },
        },
      ],
    } as unknown as import('../planning/change-plan').Planning;
    const original = structuredClone(planning);
    expect(validateContent(c, graph, planning).errors).toEqual([]);
    c.plan = 'ALTERNATIVE';
    expect(validateContent(c, graph, planning).errors).toHaveLength(1);
    c.plan = 'PLAN';
    c.item = 'OTHER';
    expect(validateContent(c, graph, planning).errors).toHaveLength(1);
    expect(planning).toEqual(original);
  });
  it('rejects identifier collisions and invalid identities', () => {
    for (const id of ['LIST', '', 'bad id', 'LIMIT']) {
      const c = complete();
      c.components.push({ ...component(), id, name: 'Duplicate', purpose: 'Collision' });
      expect(() => make(c)).toThrow();
    }
    const c = complete();
    c.components.push({ ...c.components[0]! });
    expect(() => make(c)).toThrow();
  });
  it('normalizes duplicates only for symmetric associations and flags dependency cycles', () => {
    const c = complete(),
      first = c.components[0]!,
      other = {
        ...first,
        id: component().id,
        kind: 'Integration' as const,
        name: 'Catalog adapter',
      };
    c.components.push(other);
    const a = { ...c.relationships[0]!, id: relationship().id, from: first.id, to: other.id };
    c.relationships = [a, { ...a, id: relationship().id, from: a.to, to: a.from }];
    expect(report(c).cycle).toBe(true);
    expect(report(c).ready).toBe(true);
    for (const link of c.relationships) link.kind = 'Integration association';
    expect(report(c).errors.join()).toContain('Duplicate');
  });
  it('requires an explicit cascade and leaves originals untouched', () => {
    const c = complete(),
      id = c.components[0]!.id;
    expect(() => removeComponent(c, id)).toThrow();
    expect(removeComponent(c, id, true).relationships).toHaveLength(0);
    expect(c.relationships).toHaveLength(1);
    expect(model.text).toBe(source);
  });
  it('keeps unknowns unresolved while permitting a clarification review', async () => {
    const c = complete();
    c.components[0]!.questions = 'Which format?';
    c.verification = '';
    const d = make(c);
    expect(report(c).ready).toBe(false);
    await expect(decide(await reviewed(d), 'Approve design')).rejects.toThrow();
    expect(stage(latest(await decide(d, 'Return for clarification')))).toBe(
      'Return for clarification',
    );
    expect(stage(latest(await decide(d, 'Reject proposal')))).toBe('Reject proposal');
  });
  it('matches an independent UTF-8 test vector and preserves content field order', async () => {
    const content = { ...blank(), objective: 'Écho · 東京 "A"\n/' };
    const e = { version: 1, content, reviews: [] };
    const d = { ...base, id: 'VD-11111111-2222-4333-8444-555555555555', versions: [e] };
    const hash = await designDigest(d, e);
    expect(hash).toBe('a730defd77ec59c5f016a55d854be29b705d82c5fbf9e70c5d657d631ba61d88');
    const { objective, ...fields } = content;
    expect(await designDigest(d, { ...e, content: { ...fields, objective } })).not.toBe(hash);
    expect(
      await designDigest(d, {
        ...e,
        content: { ...content, objective: objective.normalize('NFD') },
      }),
    ).not.toBe(hash);
  });
  it('binds every identity and version position, excluding appended review history', async () => {
    const draft = make(),
      v = latest(draft);
    const hash = await designDigest(draft, v);
    for (const patch of [
      { id: draft.id + '-x' },
      { project: 'X' },
      { feature: 'F-2' },
      { revision: 4 },
      { digest: 'f'.repeat(64) },
    ]) {
      expect(await designDigest({ ...draft, ...patch }, v)).not.toBe(hash);
    }
    expect(await designDigest(draft, { ...v, version: 2 })).not.toBe(hash);
    const reviewedVersion = latest(await reviewed(draft));
    expect(await designDigest(draft, reviewedVersion)).toBe(hash);
    expect(reviewedVersion.reviews[0]!.contentDigest).toBe(hash);
  });
  it('approves only a reviewed synthetic version and starts edits without approval', async () => {
    const d = make();
    await expect(decide(d, 'Approve design')).rejects.toThrow();
    const approved = await confirmed(d);
    expect(stage(latest(approved))).toBe('Approve design');
    expect(latest(approved).reviews[1]?.contentDigest).toMatch(/^[a-f0-9]{64}$/);
    const c = complete();
    c.objective = 'Alternative';
    const edited = revise(approved, base, c, report(c));
    expect(stage(latest(edited))).toBe('Draft');
    expect(edited.versions[0]!.reviews).toEqual(latest(approved).reviews);
    await expect(decide(edited, 'Approve design')).rejects.toThrow();
  });
  it('checks individual data gaps without treating placeholders as decisions', () => {
    const c = complete();
    c.components[0]!.inputs = 'Unknown';
    c.components[0]!.constraints = 'TBD';
    c.verification = 'Pending';
    const result = report(c);
    expect(result.errors).toEqual([]);
    expect(result.ready).toBe(false);
    expect(result.gaps.length).toBeGreaterThan(0);
    expect(result.questions.length).toBeGreaterThan(0);
  });
  it('requires an exact developer and rationale, and rejects a different body under the same version', async () => {
    const d = await reviewed(make());
    await expect(
      review(d, base, report(latest(d).content), 'Approve design', '   ', 'Reason'),
    ).rejects.toThrow();
    await expect(
      review(d, base, report(latest(d).content), 'Approve design', 'Developer', '  '),
    ).rejects.toThrow();
    const swapped = structuredClone(d);
    latest(swapped).content.components[0]!.name = 'Another component';
    await expect(decide(swapped, 'Approve design')).rejects.toThrow();
    expect(stage(latest(d))).toBe('Review design');
  });
  it('blocks stale projects, features, revision ids and digests', async () => {
    const d = await reviewed(make());
    for (const other of [
      { ...base, revision: 2 },
      { ...base, digest: 'b'.repeat(64) },
      { ...base, feature: 'F-99' },
      { ...base, project: 'PRJ-99' },
    ]) {
      expect(matchesBase(d, other)).toBe(false);
      await expect(decide(d, 'Approve design', other)).rejects.toThrow();
      expect(() => revise(d, other, complete(), report(complete()))).toThrow();
    }
  });
});
describe('Synthetic portable design packages', () => {
  const confirm = () => true;
  let workspace: ProjectWorkspaceStore;
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    workspace = TestBed.inject(ProjectWorkspaceStore);
    expect(await workspace.models.importFile(new File([source], 'catalog.json'))).toBe(true);
    expect(workspace.create('Synthetic only', '', true, confirm)).toBe(true);
  });
  it('surfaces the latest saved disposition per feature draft in read-only Explorer', async () => {
    const b = await designBase(workspace.project()!.metadata.id, workspace.models.session());
    const c = complete();
    const d = await decide(make(c, b), 'Return for clarification', b);
    const previous = await confirmed(make(c, b));
    const next = revise(previous, b, { ...c, objective: 'Revised catalog' }, report(c));
    const other = make(c, { ...b, feature: 'SYN-900' });
    workspace.updateVisualDesigns([d, next, other]);
    const fixture = TestBed.createComponent(VisualSystemExplorer);
    const host = fixture.nativeElement as HTMLElement;
    const instance = fixture.componentInstance;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('.portfolio')?.textContent).toContain('Current revision');
    });
    const rows = host.querySelectorAll('.portfolio div');
    expect(rows.length).toBe(2);
    expect(rows.item(0).textContent).toContain('Clarification needed');
    expect(rows.item(1).textContent).toContain('Draft · v2');
    expect(host.querySelector('.headline .primary')?.textContent).toMatch(/Design Mode\s*\(2\)/);
    expect(instance.designing()).toBe(false);
    expect(instance.graph()!.nodes.size).toBe(graph.nodes.size);
    expect(instance.graph()!.nodes.has('draft:' + c.components[0]!.id)).toBe(false);
    expect(workspace.models.history()).toHaveLength(1);
    expect(workspace.models.model()?.text).toBe(source);
  });
  it('distinguishes earlier revisions and reused ids with a changed base digest', async () => {
    const b = await designBase(workspace.project()!.metadata.id, workspace.models.session());
    const draft = make(complete(), b);
    workspace.updateVisualDesigns([draft]);
    const fixture = TestBed.createComponent(VisualSystemExplorer);
    const explorer = fixture.componentInstance;
    fixture.detectChanges();
    const store = workspace.models;
    const revised = inspectModel(model.file, source + '\n');
    if (!('model' in revised)) throw Error('Synthetic revision invalid');
    expect(
      store.commitRevision(store.revision(), revised.model, {
        transaction: 'synthetic',
        operation: 'Whitespace',
        reason: 'Synthetic',
        locations: [],
        validation: 'Synthetic',
      }),
    ).toBe(true);
    const current = await designBase(b.project, store.session());
    workspace.updateVisualDesigns([
      draft,
      make(complete(), current),
      make(complete(), { ...current, digest: b.digest }),
    ]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(explorer.savedDesigns().map((v) => v.scope)).toEqual([
        'Earlier revision',
        'Current revision',
        'Different base',
      ]);
    });
    expect(store.history().length).toBe(2);
    expect(workspace.project()?.visualDesigns?.[0]).toBe(draft);
  });
  it('enters Design Mode explicitly, picks canvas endpoints and keeps the Explorer frame intact', async () => {
    const fixture = TestBed.createComponent(VisualSystemExplorer);
    fixture.detectChanges();
    const explorer = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent.trim() === name)!;
    expect(host.querySelector('studio-component-designer')?.hasAttribute('hidden')).toBe(true);
    expect(workspace.project()?.visualDesigns).toBeUndefined();
    expect(workspace.models.history()).toHaveLength(1);
    const id = declarations(explorer.graph()!).get('LIST')!;
    explorer.setLens({ query: 'LIST', exactId: true });
    explorer.pick(id.key);
    explorer.camera({ zoom: 1.75, pan: { x: 120, y: 20 } });
    const before = structuredClone(explorer.state());
    const designer = explorer.designer()!;
    button('Design Mode').click();
    fixture.detectChanges();
    await fixture.whenStable();
    if (!designer.base()) await designer.begin();
    fixture.detectChanges();
    expect(designer.stale()).toBe(false);
    designer.add();
    const proposal = designer.proposal()!;
    expect(proposal.references).toContain('LIST');
    designer.connect();
    designer.endpoint.set('to');
    designer.pick(id.key);
    expect(designer.link()?.to).toBe('LIST');
    expect(designer.link()?.from).toBe(proposal.id);
    expect(designer.link()?.kind).toBe('');
    expect(designer.diagram().links.some((e) => e.type === 'Proposed relationship')).toBe(false);
    expect(workspace.dirty()).toBe(true);
    button('Return to Explorer').click();
    fixture.detectChanges();
    expect(explorer.state()).toEqual(before);
    expect(explorer.scope().nodes.every((n) => !n.proposal)).toBe(true);
    expect(workspace.project()?.visualDesigns).toBeUndefined();
    button('Design Mode').click();
    fixture.detectChanges();
    expect(designer.edit().components[0]?.id).toBe(proposal.id);
    expect(workspace.models.model()?.text).toBe(source);
  });
  it('renders the full synthetic review sequence without enabling model edits or execution', async () => {
    const fixture = TestBed.createComponent(VisualSystemExplorer);
    fixture.detectChanges();
    const explorer = fixture.componentInstance;
    explorer.designing.set(true);
    const editor = explorer.designer()!;
    await editor.begin();
    const root = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.design button')).find(
        (e) => e.innerText?.trim() === label || e.textContent.trim() === label,
      )!;
    const before = workspace.models.session();
    editor.edit.set(complete());
    fixture.detectChanges();
    button('Save draft').click();
    fixture.detectChanges();
    editor.tab.set('Review');
    fixture.detectChanges();
    expect(button('Approve design').disabled).toBe(true);
    editor.developer = 'Fixture developer';
    editor.reason = 'Checked the synthetic reference and selection rule.';
    button('Review design').click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(stage(latest(editor.draft()!))).toBe('Review design'));
    fixture.detectChanges();
    expect(button('Approve design').disabled).toBe(false);
    editor.reason = 'The reviewed synthetic objective and constraints match.';
    button('Approve design').click();
    await vi.waitFor(() => expect(stage(latest(editor.draft()!))).toBe('Approve design'));
    editor.edit().objective = 'Updated objective';
    editor.changed();
    fixture.detectChanges();
    expect(button('Approve design').disabled).toBe(true);
    button('Save draft').click();
    fixture.detectChanges();
    expect(stage(latest(editor.draft()!))).toBe('Draft');
    expect(workspace.models.session()).toBe(before);
    expect(workspace.project()?.specifications).toBeUndefined();
    expect(workspace.project()?.planning).toBeUndefined();
  });
  it('invalidates a live review when the model context changes', async () => {
    const saved = await example();
    const fixture = TestBed.createComponent(VisualSystemExplorer);
    fixture.detectChanges();
    const designer = fixture.componentInstance.designer()!;
    await designer.begin();
    designer.load(saved.id);
    expect(designer.stale()).toBe(false);
    workspace.models.invalidateRevisionLinks();
    expect(designer.stale()).toBe(true);
    designer.record('Approve design');
    expect(workspace.project()?.visualDesigns?.[0]).toEqual(saved);
  });
  it('keeps questions, unknowns and evidence separate from approval on reopen', async () => {
    const base = await designBase(workspace.project()!.metadata.id, workspace.models.session());
    const c = complete();
    c.components[0]!.inputs = '';
    c.questions = 'Which menu carries it?';
    c.verification = '';
    const draft = await reviewed(make(c, base));
    workspace.updateVisualDesigns([draft]);
    const project = await download();
    const loaded = await readProjectPackage(project.blob);
    const row = loaded.visualDesigns![0]!;
    expect(latest(row).content).toEqual(c);
    await expect(decide(row, 'Approve design', base)).rejects.toThrow();
    expect(loaded.model.active).toBe(1);
  });
  async function download() {
    let file: ProjectDownload | undefined;
    expect(await workspace.save((x) => (file = x))).toBe(true);
    return file!;
  }
  async function example() {
    const b = await designBase(workspace.project()!.metadata.id, workspace.models.session());
    const approval = await confirmed(make(complete(), b));
    workspace.updateVisualDesigns([approval, make(complete(), b)]);
    return approval;
  }
  it('keeps approval history passive and separate after editing and reopening a new version', async () => {
    const saved = await example(),
      n = latest(saved).content.components[0]!;
    const next = structuredClone(latest(saved).content);
    next.components[0]!.name = 'TitleSelectorCompact';
    workspace.updateVisualDesigns([revise(saved, saved, next, report(next))]);
    const portable = await download();
    expect(await workspace.open(new File([portable.blob], portable.filename), confirm)).toBe(true);
    const d = workspace.project()?.visualDesigns![0]!;
    expect(d.versions).toHaveLength(2);
    expect(d.versions[0]!.content.components[0]!.name).toBe(n.name);
    expect(stage(d.versions[0]!)).toBe('Approve design');
    expect(stage(latest(d))).toBe('Draft');
    expect(workspace.project()?.specifications).toBeUndefined();
    expect(workspace.models.history()).toHaveLength(1);
    expect(workspace.models.model()?.text).toBe(source);
  });
  it('supports old manifests and multiple drafts, exact review content and dirty state', async () => {
    const old = await download();
    expect(old.snapshot.visualDesigns).toBeUndefined();
    expect(await workspace.open(new File([old.blob], old.filename), confirm)).toBe(true);
    const session = workspace.models.session();
    const d = await example();
    expect(workspace.dirty()).toBe(true);
    expect(workspace.models.session()).toBe(session);
    const pkg = await download();
    expect(workspace.dirty()).toBe(false);
    expect(pkg.snapshot.artifactCount).toBe(old.snapshot.artifactCount + 1);
    expect(await workspace.open(new File([pkg.blob], pkg.filename), confirm)).toBe(true);
    expect(workspace.project()?.visualDesigns).toHaveLength(2);
    expect(workspace.project()?.visualDesigns?.[0]).toEqual(d);
    expect(workspace.models.model()?.text).toBe(source);
    expect(workspace.models.history()).toHaveLength(1);
  });
  it('rejects damaged bytes before swapping the open project', async () => {
    await example();
    const pkg = await download();
    const data = JSON.parse(await pkg.blob.text());
    const entry = data.artifacts.find(
      (a: { sha256: string }) => a.sha256 === data.visualDesigns.sha256,
    );
    entry.byteSize++;
    const before = workspace.project();
    expect(await workspace.open(new File([JSON.stringify(data)], 'invalid.json'), confirm)).toBe(
      false,
    );
    expect(workspace.project()).toBe(before);
  });
  it('rejects altered review content, invalid history and bad references even with a recomputed table digest', async () => {
    await example();
    const pkg = await download();
    for (const modify of [
      (d: Draft) => (d.digest = 'b'.repeat(64)),
      (d: Draft) => (latest(d).content.objective = 'Substituted'),
      (d: Draft) => latest(d).reviews.shift(),
      (d: Draft) => (latest(d).reviews[0]!.version = 9),
      (d: Draft) => (latest(d).content.relationships[0]!.to = 'MISSING'),
      (d: Draft) => Object.assign(d, { authorizeImplementation: true }),
      (d: Draft) => (latest(d).content.components[0]!.references = ['MISSING']),
    ]) {
      const data = JSON.parse(await pkg.blob.text());
      const entry = data.artifacts.find(
        (a: { sha256: string }) => a.sha256 === data.visualDesigns.sha256,
      );
      const rows = JSON.parse(Buffer.from(entry.base64, 'base64').toString('utf8'));
      modify(rows[0]);
      const bytes = Buffer.from(JSON.stringify(rows));
      entry.byteSize = bytes.length;
      entry.base64 = bytes.toString('base64');
      entry.sha256 = data.visualDesigns.sha256 = createHash('sha256').update(bytes).digest('hex');
      await expect(readProjectPackage(new Blob([JSON.stringify(data)]))).rejects.toThrow();
    }
  });
});
