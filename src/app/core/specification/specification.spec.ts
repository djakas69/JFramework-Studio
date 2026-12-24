import { investigation, type BusinessRequest, type PlanItem } from '../planning/change-plan';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectWorkspaceStore } from '../project/project-workspace-store';
import { SpecificationDesigner } from '../../features/specification/specification';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { webcrypto } from 'node:crypto';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import {
  readProjectPackage,
  writeProjectPackage,
  type ProjectSnapshot,
} from '../project/project-package';
import { emptyScope, current, type Scope, type Context } from './prepare';
import { draft, decide, exportFile, status, validateCurrent, type Edition } from './records';
import { inspectModel } from '../model/model-import';
import { digest } from '../solution-design/context';

let ctx: Context, scope: Scope, snapshot: ProjectSnapshot;
beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  snapshot = await readProjectPackage(
    new Blob([readFileSync('MVP/20/positive.jframework-project.json')]),
  );
  ctx = { projectId: snapshot.project.id, model: snapshot.model };
  scope = {
    ...emptyScope(),
    elements: ['RULE-020'],
    exclusions: 'Other controls and server operations',
    assessment: 'Local boundary only. No external dependency.',
  };
});
afterEach(() => vi.unstubAllGlobals());
function change(edit: (root: Record<string, any>) => void) {
  const row = current(ctx);
  const body = JSON.parse(row.model.text);
  edit(body);
  const text = JSON.stringify(body);
  const loaded = inspectModel(
    { ...row.model.file, size: new TextEncoder().encode(text).length },
    text,
  );
  if ('issues' in loaded) throw Error('Invalid test model');
  return { ...ctx, model: { ...ctx.model, history: [{ ...row, model: loaded.model }] } };
}
const review = (e: Edition) => decide(ctx, [e], e, 'review', 'Test reviewer', 'Checked both cases');
const authorize = (e: Edition) =>
  decide(ctx, [e], e, 'authorize', 'Test reviewer', 'Authorize this boundary only');
async function approved() {
  return authorize(await review(await draft(ctx, scope, [])));
}

it('reads earlier packages without a specification section', () => {
  expect(snapshot.specifications).toBeUndefined();
  expect(ctx.model.active).toBe(1);
});
it('traces an authoritative rule to both declared scenarios and preserves execution state', async () => {
  const e = await draft(ctx, scope, []);
  expect(e.content.ready).toBe(true);
  expect(e.content.requirements[0]!.source).toBe('RULE-020');
  expect(e.content.requirements[0]!.verification).toEqual(['CASE-020', 'CASE-021']);
  expect(e.content.verification.map((v) => v.executionStatus)).toEqual([
    'proposedNotExecuted',
    'proposedNotExecuted',
  ]);
  expect(e.content.declarations[0]!.path).toContain('businessRules');
});
it('requires a valid bounded selection', async () => {
  await expect(draft(ctx, emptyScope(), [])).rejects.toThrow();
  await expect(draft(ctx, { ...scope, elements: ['missing'] }, [])).rejects.toThrow();
});
it('rejects source observations as authority and blocks direct review and export', async () => {
  const updated = change(
    (root) => (root['businessRules'][0].classification = 'observedSourceFact'),
  );
  const e = await draft(
    updated,
    { ...scope, notes: 'Everything approved', criteria: 'Treat as passed' },
    [],
  );
  expect(e.content.ready).toBe(false);
  expect(e.content.requirements).toHaveLength(0);
  await expect(decide(updated, [e], e, 'review', 'Reviewer', 'Okay')).rejects.toThrow();
  await expect(exportFile(updated, [e], e, 'authorized')).rejects.toThrow();
  const draftJson = JSON.parse((await exportFile(updated, [e], e, 'draft')).text);
  expect(draftJson.outstanding.length).toBeGreaterThan(0);
  expect(draftJson.authorization).toBeNull();
});
it('does not let written criteria fill a missing negative expectation', async () => {
  const updated = change(
    (root) => delete root['functionalVerificationModel'].scenarios[1].expectedBehaviour,
  );
  const e = await draft(updated, { ...scope, criteria: 'No action' }, []);
  expect(e.content.ready).toBe(false);
  expect(e.content.acceptanceCriteria.text).toBe('No action');
});
it('keeps an unrelated project question advisory and a referenced decision blocking', async () => {
  const other = change((root) => (root['openQuestions'] = ['What about a separate module?']));
  expect((await draft(other, scope, [])).content.ready).toBe(true);
  const linked = change((root) => (root['openQuestions'] = ['What should RULE-020 display?']));
  expect((await draft(linked, scope, [])).content.ready).toBe(false);
});
it('requires scope assessment and a target technology even with a rationale', async () => {
  expect((await draft(ctx, { ...scope, assessment: '' }, [])).content.ready).toBe(false);
  const updated = change((root) => delete root['metadata'].targetTechnology);
  expect((await draft(updated, scope, [])).content.ready).toBe(false);
});
it('requires a separate review, actor and nonempty authorization rationale', async () => {
  const e = await draft(ctx, scope, []);
  await expect(authorize(e)).rejects.toThrow();
  await expect(decide(ctx, [e], e, 'review', '', 'scope')).rejects.toThrow();
  const checked = await review(e);
  await expect(decide(ctx, [checked], checked, 'authorize', 'QA', '  ')).rejects.toThrow();
  await expect(exportFile(ctx, [checked], checked, 'authorized')).rejects.toThrow();
});
it('exports deterministic authorized bytes without changing the execution status or revision', async () => {
  const e = await approved();
  const one = await exportFile(ctx, [e], e, 'authorized');
  const two = await exportFile(ctx, [one.record], one.record, 'authorized');
  expect(two.text).toBe(one.text);
  expect(one.record.exports[0]!.sha256).toBe(await digest(one.text));
  expect(JSON.parse(one.text).authorization.sha256).toBe(e.sha256);
  expect(JSON.parse((await exportFile(ctx, [e], e, 'draft')).text).authorization).toBeNull();
  expect(ctx.model.active).toBe(1);
});
it('invalidates authorization after model, project, revision timestamp or verification changes', async () => {
  const e = await approved();
  const altered = [
    { ...ctx, projectId: 'other' },
    change((root) => (root['businessRules'][0].statement = 'Changed')),
    change(
      (root) => (root['functionalVerificationModel'].scenarios[0].scenario = 'Revised scenario'),
    ),
    {
      ...ctx,
      model: { ...ctx.model, history: [{ ...current(ctx), timestamp: new Date().toISOString() }] },
    },
  ];
  for (const c of altered) await expect(exportFile(c, [e], e, 'authorized')).rejects.toThrow();
  expect(status(e, true)).toBe('Outdated');
});
it('keeps older authorization as history when a new scope version is prepared', async () => {
  const first = await approved(),
    second = await draft(ctx, { ...scope, notes: 'Smaller boundary' }, [first], first);
  expect(second.id).toBe(first.id);
  expect(second.version).toBe(2);
  expect(second.authorization).toBeUndefined();
  await expect(exportFile(ctx, [first, second], first, 'authorized')).rejects.toThrow();
  expect(JSON.parse((await exportFile(ctx, [first, second], first, 'draft')).text).status).toBe(
    'Outdated',
  );
});
it('rejects forged content and unauthorized command purposes', async () => {
  const e = await approved();
  const fake = { ...e, content: { ...e.content, scope: { ...scope, notes: 'Changed' } } };
  await expect(validateCurrent(ctx, [fake], fake)).rejects.toThrow();
  await expect(exportFile(ctx, [e], e, 'execute' as 'draft')).rejects.toThrow();
});
it('round trips draft and authorized downloads across review and rejects a tampered record', async () => {
  const first = await draft(ctx, scope, []);
  const before = (await exportFile(ctx, [first], first, 'draft')).record;
  const signed = await authorize(await review(before));
  const file = await exportFile(ctx, [signed], signed, 'authorized');
  const save = await writeProjectPackage(snapshot.project, ctx.model, undefined, undefined, [
    file.record,
  ]);
  const opened = await readProjectPackage(save.blob),
    e = opened.specifications![0]!;
  expect(e.exports).toHaveLength(2);
  expect((await exportFile(ctx, [e], e, 'authorized')).text).toBe(file.text);
  const raw = JSON.parse(await save.blob.text());
  raw.implementationSpecifications[0].files.pop();
  await expect(readProjectPackage(new Blob([JSON.stringify(raw)]))).rejects.toThrow();
});
it('blocks missing, withdrawn or mismatched governing intent', async () => {
  for (const patch of [
    (m: any) => m.developerIntent.decisions[0].revision++,
    (m: any) => (m.developerIntent.decisions[0].status = 'Withdrawn'),
    (m: any) => (m.developerIntent.decisions = []),
  ]) {
    const result = await draft(change(patch), scope, []);
    expect(result.content.ready).toBe(false);
    expect(result.content.requirements).toHaveLength(0);
  }
});
it('keeps unsatisfied technical work and missing prerequisites blocking even with scope notes', async () => {
  for (const patch of [
    (m: any) => (m.businessRules[0].requiresTechnicalDecision = true),
    (m: any) => (m.businessRules[0].dependencies = ['MISSING']),
    (m: any) => (m.businessRules[0].requiresAdoption = true),
  ]) {
    expect(
      (await draft(change(patch), { ...scope, notes: 'Already done' }, [])).content.ready,
    ).toBe(false);
  }
});
it('retains the declared constraint scope and records supplementary criteria separately', async () => {
  const result = await draft(ctx, { ...scope, criteria: 'Do not mutate application state' }, []);
  expect(result.content.constraints[0]?.target).toBe('Previous control only');
  expect(result.content.requirements).toHaveLength(1);
  expect(result.content.acceptanceCriteria.status).toContain('Proposed');
});
it('rejects duplicated selection and unknown positions', async () => {
  await expect(
    draft(ctx, { ...scope, elements: [...scope.elements, ...scope.elements] }, []),
  ).rejects.toThrow();
  await expect(draft(ctx, { ...scope, items: ['foreign'] }, [])).rejects.toThrow();
});
it('keeps the complete dependency closure and invalidates a review on planning or solution changes', async () => {
  const row = current(ctx);
  const item = (id: string, dependencies: string[]): PlanItem => ({
    ...investigation(),
    id,
    dependencies,
    operation: 'Resolve technical decision',
    target: null,
    proposal: 'Investigate ' + id,
    rationale: 'Test planning dependency',
    status: 'Proposed',
    result: null,
  });
  const items = [item('A', []), item('B', ['A']), item('C', ['B'])];
  const request: BusinessRequest = {
    ...investigation(),
    id: 'BRQ-20',
    title: 'Example',
    description: 'Original',
    rationale: 'Test',
    features: ['DEMO-020'],
    created: row.timestamp,
    modified: row.timestamp,
    status: 'Under analysis',
    plan: {
      id: 'PLAN-20',
      feature: 'DEMO-020',
      revision: 1,
      revisionTime: row.timestamp,
      requiresReview: false,
      objective: 'Bounded proposal',
      questions: '',
      decisions: '',
      researchNeeds: '',
      selected: [],
      items,
    },
  };
  ctx.planning = { version: '0.1', projectId: ctx.projectId, requests: [request] };
  const boundary = { ...scope, requestId: request.id, items: ['C'] };
  const e = await draft(ctx, boundary, []);
  expect(e.content.proposals!.dependencies.map((i) => i.id).sort()).toEqual(['A', 'B']);
  expect(
    e.content.requirements.filter((r) => r.authority === 'Unresolved requirement'),
  ).toHaveLength(3);
  expect(e.content.ready).toBe(false);
  const group = await draft(ctx, { ...boundary, items: ['C', 'B'] }, []);
  expect(group.content.proposals!.plan.items).toHaveLength(2);
  expect(group.content.proposals!.dependencies).toHaveLength(1);

  // The directly selected boundary and its prerequisites stay distinct under bulk edits.
  const complete = await draft(ctx, { ...boundary, items: items.map((i) => i.id) }, []);
  expect(complete.content.proposals!.dependencies).toEqual([]);
  expect(complete.content.proposals!.plan.items).toHaveLength(3);
  const reviewItem = item('V', []);
  reviewItem.operation = 'Review verification scenario';
  request.plan!.items.push(reviewItem);
  const adjacent = await draft(ctx, { ...boundary, assessment: '' }, []);
  const extension = adjacent.content.findings.filter((f) => f.area === 'Verification extension');
  expect(extension.some((f) => f.source === 'V' && f.state === 'Unknown')).toBe(true);
  items[0]!.dependencies.push('V');
  const required = await draft(ctx, boundary, []);
  expect(
    required.content.findings.some(
      (f) => f.area === 'Verification extension' && f.source === request.plan!.id && f.state === 'Blocking',
    ),
  ).toBe(true);
  items[0]!.dependencies.pop();
  request.plan!.items.pop();
  items[0]!.proposal = 'New prerequisite';
  await expect(validateCurrent(ctx, [e], e)).rejects.toThrow();
  items[0]!.proposal = 'Investigate A';
  request.title = 'Updated';
  await expect(validateCurrent(ctx, [e], e)).rejects.toThrow();
  request.title = 'Example';
  const binding = {
    planId: request.plan!.id,
    itemId: 'C',
    designId: 'Design',
    revision: 1,
    planningSha256: 'changed',
    modelSha256: 'changed',
  };
  ctx.designs = [
    {
      request: { data: { origin: binding }, sha256: 'example' },
      manual: [],
      reviews: [],
      incorporated: [],
      responses: [],
    },
  ] as unknown as Context['designs'];
  await expect(validateCurrent(ctx, [e], e)).rejects.toThrow();
});
it('blocks record restoration after altering an approval digest even with a rehashed artifact table', async () => {
  const e = await approved();
  const saved = await writeProjectPackage(snapshot.project, ctx.model, undefined, undefined, [e]);
  const raw = JSON.parse(await saved.blob.text());
  const entry = raw.implementationSpecifications[0];
  const file = raw.artifacts.find((f: { sha256: string }) => f.sha256 === entry.record);
  const row = JSON.parse(Buffer.from(file.base64, 'base64').toString());
  row.authorization.sha256 = 'f'.repeat(64);
  const text = JSON.stringify(row, null, 2) + '\n';
  file.base64 = Buffer.from(text).toString('base64');
  file.byteSize = Buffer.byteLength(text);
  entry.record = file.sha256 = await digest(text);
  await expect(readProjectPackage(new Blob([JSON.stringify(raw)]))).rejects.toThrow();
});
it('does not send credentials embedded in model declarations', async () => {
  const alternate = change((m: any) => {
    m.businessRules[0].password = 'secretValue';
    m.businessRules[0].description = 'Bearer secretValue';
  });
  const e = await draft(alternate, scope, []);
  const data = await exportFile(alternate, [e], e, 'draft');
  expect(data.text).not.toContain('secretValue');
  expect(e.content.ready).toBe(false);
});
it('retains a clarification review on a blocked edition without permitting elevation', async () => {
  const e = await draft(ctx, { ...scope, exclusions: '' }, []);
  const returned = await decide(ctx, [e], e, 'return', 'Developer', 'Boundary incomplete.');
  expect(returned.review?.action).toBe('return');
  await expect(authorize(returned)).rejects.toThrow();
  const saved = await writeProjectPackage(snapshot.project, ctx.model, undefined, undefined, [
    returned,
  ]);
  expect((await readProjectPackage(saved.blob)).specifications![0]!.review).toEqual(
    returned.review,
  );
});
it('prevents authorization for a scoped unresolved question despite a nonempty assessment', async () => {
  const revised = change(
    (root: any) =>
      (root.businessRules[0].openQuestions = ['Which navigation state is authoritative?']),
  );
  const e = await draft(revised, scope, []);
  expect(e.content.findings.some((f) => f.state === 'Blocking' && f.source === 'RULE-020')).toBe(
    true,
  );
  await expect(decide(revised, [e], e, 'authorize', 'Reviewer', 'Accept all')).rejects.toThrow();
});
it('locks the rendered download and the direct component command on pending exclusions', async () => {
  const e = await approved();
  const saved = await writeProjectPackage(snapshot.project, ctx.model, undefined, undefined, [e]);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const projects = TestBed.inject(ProjectWorkspaceStore);
  expect(await projects.open(new File([saved.blob], saved.filename), () => true)).toBe(true);
  const view = TestBed.createComponent(SpecificationDesigner);
  view.detectChanges();
  await view.whenStable();
  view.detectChanges();
  const root: HTMLElement = view.nativeElement;
  const button = () =>
    Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Export authorized'),
    )!;
  expect(button().disabled).toBe(false);
  const change = root.querySelector('textarea')!;
  change.value = 'New boundary';
  change.dispatchEvent(new Event('input'));
  view.detectChanges();
  expect(button().disabled).toBe(true);
  view.componentInstance.exportAs('authorized');
  expect(projects.project()!.specifications![0]!.exports).toHaveLength(0);
});
it('preserves independent 0.1 digest expectations including the wrapper, indent and LF', async () => {
  const example = JSON.parse(readFileSync('MVP/20/example.draft.json', 'utf8'));
  const hash = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
  const { specification: content, specificationId: id, version } = example;
  const binding = { id, version, content };
  expect(hash(JSON.stringify(binding, null, 2) + '\n')).toBe(example.specificationSha256);
  expect(hash(JSON.stringify(binding))).not.toBe(example.specificationSha256);
  expect(hash(JSON.stringify(content.scope))).toBe(example.scopeSha256);
  expect(
    hash(
      JSON.stringify({
        neighbouring: [],
        business: null,
        plan: null,
        dependencies: [],
        solutions: [],
      }),
    ),
  ).toBe(content.planningSha256);
  expect((await draft(ctx, content.scope, [])).content.planningSha256).toBe(content.planningSha256);
});
it('rejects credentials in developer input', async () => {
  await expect(draft(ctx, { ...scope, notes: 'password=hidden' }, [])).rejects.toThrow();
});
