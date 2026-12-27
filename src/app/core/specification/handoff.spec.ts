import {
  prepareFeedback,
  requestArtifact,
  assertCurrent,
  attachAnalysis,
  reconciliation,
  reviewFeedback,
  adoption,
  decisions25,
  type FeedbackContext,
  type Feedback,
} from './feedback';
import { sha256 } from '../sha256';
import { ModelStore } from '../model/model-store';
import {
  eligibility,
  assess,
  authority,
  compare,
  importResult,
  superseded,
  template,
  type Attempts,
  type Decision,
} from './implementation-review';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { webcrypto, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { ImplementationFeedback } from '../../features/visual-system/feedback';
import { ImplementationReview } from '../../features/visual-system/implementation-review';
import { DesignHandoff } from '../../features/visual-system/handoff';
import { PlanningStore } from '../planning/planning-store';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ProjectWorkspaceStore } from '../project/project-workspace-store';
import {
  readProjectPackage,
  writeProjectPackage,
  type ProjectSnapshot,
} from '../project/project-package';
import { designBase } from '../visual-system/design-storage';
import { projectSystem } from '../visual-system/projection';
import { buildSemanticIndex } from '../model/semantic-index';
import {
  blank,
  latest,
  component,
  revise,
  validateContent,
  review,
  type Draft,
} from '../visual-system/design';
import { draft, decide, json, type Edition } from './records';
import { inspectModel } from '../model/model-import';
import { projectWorkflows } from '../../features/workflow-designer/workflow-projection';
import { semanticFields, visualScope, protect, designInput } from './visual-input';
import { current } from './prepare';
import {
  createRequest,
  inspectOrigin,
  checkActive,
  clarification,
  implementation,
  downloadRequest,
  type Workspace,
  type Handoff,
} from './handoff';

let saved: ProjectSnapshot, ctx: Workspace, design: Draft;
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const key = () => ({ id: design.id, version: latest(design).version });
const findings = (d: Draft) =>
  validateContent(
    latest(d).content,
    projectSystem(current(ctx).model, buildSemanticIndex(current(ctx).model)),
  );
async function setup(positive = true) {
  saved = await readProjectPackage(
    new Blob([readFileSync('MVP/20/positive.jframework-project.json')]),
  );
  ctx = { projectId: saved.project.id, model: saved.model, specifications: [] };
  const b = await designBase(ctx.projectId, ctx.model);
  const c = {
    ...blank(),
    objective: 'Synthetic only · expose the local page boundary state.',
    exclusions: 'Other controls, networking and storage.',
    verification: 'Check availability at page one and page two with evidence of navigation events.',
    decisions: 'Use the existing page number. Disable on page one. No data fetching when disabled.',
  };
  c.components.push({
    ...component(),
    id: 'CMP-023',
    name: 'PageBoundary',
    kind: 'User interface',
    purpose: 'Display the availability of the Previous action.',
    inputs: 'Positive current page number.',
    outputs: 'Boolean enabled state.',
    constraints: 'Only the existing Previous control. No networking or persistence.',
    rationale: 'Make the approved boundary explicit.',
    references: ['RULE-020'],
  });
  if (!positive) {
    c.questions = 'Which states are in scope?';
    c.components[0]!.inputs = '';
  }
  const graph = projectSystem(current(ctx).model, buildSemanticIndex(current(ctx).model));
  design = revise(undefined, b, c, validateContent(c, graph));
  design = await review(
    design,
    b,
    findings(design),
    'Review design',
    'Synthetic developer',
    'Checked the proposed boundary only.',
  );
  design = await review(
    design,
    b,
    findings(design),
    positive ? 'Approve design' : 'Return for clarification',
    'Synthetic developer',
    'Catalog fixture scope and evidence.',
  );
  ctx.visualDesigns = [design];
  return design;
}
beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  await setup();
});
afterEach(() => vi.unstubAllGlobals());
async function generate(prev?: Edition) {
  const edition = await draft(ctx, visualScope(design, latest(design)), ctx.specifications, prev);
  ctx.specifications = [...ctx.specifications, edition];
  return edition;
}
async function authorize() {
  const e = await generate();
  if (!e.content.ready)
    throw Error(
      'Blocked: ' +
        JSON.stringify(
          e.content.findings.filter((f) => f.state === 'Blocking' || f.state === 'Unknown'),
        ).slice(0, 460),
    );
  const reviewed = await decide(
    ctx,
    ctx.specifications,
    e,
    'review',
    'Fixture developer',
    'Both page boundaries checked.',
  );
  ctx.specifications = [reviewed];
  const grant = await decide(
    ctx,
    ctx.specifications,
    reviewed,
    'authorize',
    'Fixture developer',
    'Only the exact local synthetic Previous action.',
  );
  ctx.specifications = [grant];
  return grant;
}
async function save(rows: Handoff[]) {
  return writeProjectPackage(
    saved.project,
    saved.model,
    ctx.planning,
    ctx.designs,
    ctx.specifications,
    ctx.visualDesigns,
    rows,
  );
}
function declaredWorkflow(flow: unknown) {
  const text = JSON.stringify({ behaviourModel: { workflows: [flow] } });
  const parsed = inspectModel({ name: 'workflow.json', size: text.length, lastModified: 0 }, text);
  if ('issues' in parsed) throw Error('Invalid workflow fixture');
  return projectWorkflows(parsed.model)[0]!;
}

it('expands scoped source context in the declaration rows without a JSON preview', async () => {
  const text = JSON.stringify({
    technicalFindings: [{ id: 'TF-003', description: 'Raw content must stay local.' }],
    behaviourModel: {
      workflows: [
        {
          id: 'WF-001',
          steps: [{ id: 'STEP-002' }, { id: 'STEP-001' }],
          exceptionHandling: { id: 'STEP-010', description: 'Recovery is attempted only.' },
        },
      ],
    },
  });
  const parsed = inspectModel(
    { name: 'observations.json', size: text.length, lastModified: 0 },
    text,
  );
  if ('issues' in parsed) throw Error('Invalid model fixture');
  const index = buildSemanticIndex(parsed.model);
  const flow = projectWorkflows(parsed.model)[0]!;
  const view = await inspectOrigin(ctx, key());
  const fact = 'The logger receives the token. Transmission is unconfirmed.';
  view.visual.observedSourceFacts = index.elements
    .filter((e) => ['TF-003', 'WF-001'].includes(e.identifier))
    .map((e) => ({
      ...view.visual.approvedTargets[0]!,
      id: e.identifier,
      category: e.category,
      offset: e.identityOffset,
      path: e.path,
      original:
        e.identifier === 'TF-003'
          ? { description: fact }
          : semanticFields(e.category, e.node, flow),
    }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap({
              project: ctx.projectId,
              design: design.id,
              version: 1,
            }),
          },
        },
      },
      {
        provide: PlanningStore,
        useValue: {
          projects: {
            project: () => ({ metadata: saved.project, visualDesigns: [design] }),
            message: () => undefined,
            busy: () => false,
          },
          models: { session: () => saved.model, model: () => parsed.model, revision: () => 1 },
          index: () => index,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(DesignHandoff);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.componentInstance.state.set(view);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const expand = (id: string) => {
    const summary = Array.from(root.querySelectorAll('summary')).find((el) =>
      el.textContent.trim().startsWith(id + ' '),
    )!;
    summary.click();
    const details = summary.closest('details')!;
    expect(details.open).toBe(true);
    expect(details.querySelector('a')?.textContent).toContain('Inspect declaration');
    expect(details.querySelector('studio-model-evidence-links')).toBeTruthy();
    return details;
  };
  const finding = expand('TF-003');
  expect(finding.textContent).toContain(fact);
  expect(finding.textContent).not.toContain('Raw content must stay local.');
  const workflow = expand('WF-001');
  expect([...workflow.querySelectorAll('ol li')].map((el) => el.textContent.trim())).toEqual([
    'STEP-002',
    'STEP-001',
  ]);
  expect(workflow.textContent).toContain('Exception handling');
  expect(workflow.textContent).toContain('STEP-010');
  expect(workflow.textContent).toContain('Recovery is attempted only.');
  expect(root.querySelector('.preview')).toBeNull();
});
it('keeps logging observations and ordered exception context without copying evidence or adding transitions', () => {
  const description =
    'A trace log call includes the token; the catch block passes the response string and exception to the critical logger. Whether they are persisted or transmitted is not established.';
  const flow = declaredWorkflow({
    id: 'W',
    description,
    steps: [
      { id: 'B', description: 'Read password; obtain the token.', evidence: { raw: 'private' } },
      { id: 'A' },
    ],
    exceptionHandling: { id: 'E', description: 'Attempt recovery. Success is not proven.' },
  });
  expect(semanticFields('Technical finding', flow.node)).toEqual({ description });
  expect(semanticFields('Workflow', flow.node, flow)).toEqual({
    description,
    declaredOrder: ['B', 'A'],
    exceptionHandlers: [{ id: 'E', description: 'Attempt recovery. Success is not proven.' }],
  });
  expect(semanticFields('Workflow activity', flow.nodes[0]!.source)).toEqual({
    description: 'Read password; obtain the token.',
  });
});
it('projects only declared workflow topology and conditions', () => {
  const flow = declaredWorkflow({
    id: 'W',
    nodes: [{ id: 'N', kind: 'decision', description: 'Choose page.' }, { id: 'M' }],
    transitions: [{ id: 'L', from: 'N', to: 'M', condition: 'Page available' }],
  });
  expect(semanticFields('Workflow node', flow.nodes[0]!.source)).toEqual({
    kind: 'decision',
    description: 'Choose page.',
  });
  expect(semanticFields('Workflow transition', flow.transitions[0]!.source)).toEqual({
    from: 'N',
    to: 'M',
    condition: 'Page available',
  });
  expect(semanticFields('Workflow', flow.node, flow)).toEqual({
    declaredOrder: ['N', 'M'],
    transitionIds: ['L'],
  });
});
it('marks withheld observations without exporting runtime values, credentials or raw text', () => {
  for (const description of [
    'access_token=sample',
    'Bearer abcdefghijkl',
    'password: sample',
    'Runtime value: sample',
    'token sample3456789',
    'https://private.internal/path',
  ]) {
    const flow = declaredWorkflow({ id: 'W', description, sourceCode: 'private' });
    expect(semanticFields('Technical finding', flow.node)).toEqual({ description: '[redacted]' });
  }
});
it('preserves the original 0.1 bytes, digest and export events alongside new projections', async () => {
  const row = await createRequest(ctx, key(), clarification);
  const body = {
    ...row.body,
    requestId: 'HO-' + crypto.randomUUID(),
    formatVersion: '0.1',
    context: await designInput(ctx, key()),
  };
  const old = { body, sha256: hash(json(body)), exports: [] };
  const first = await downloadRequest(ctx, [old], old, json(body));
  const packageFile = await save([...first.history, row]);
  const restored = await readProjectPackage(packageFile.blob);
  expect(restored.handoffs).toEqual([...first.history, row]);
  expect(json(restored.handoffs![0]!.body)).toEqual(first.text);
});
it('accepts old manifests and standalone drafts without fabricating a planning association', async () => {
  expect(saved.handoffs).toBeUndefined();
  const h = await createRequest(ctx, key(), clarification);
  expect(h.body.formatVersion).toBe('0.2');
  expect(h.body.context.origin).toEqual({ request: '', plan: '', item: '' });
  expect(h.body.context.explicitReferences).toEqual(['RULE-020']);
  expect(h.body.context.approvedTargets.map((r) => r.id)).toContain('RULE-020');
  expect(h.body.context.verification.candidates.map((s) => s.id).sort()).toEqual([
    'CASE-020',
    'CASE-021',
  ]);
  expect(h.body.authorization).toBeNull();
});
it('keeps returned proposals eligible exclusively for clarification', async () => {
  await setup(false);
  const row = await createRequest(ctx, key(), clarification);
  expect(row.body.instruction).toMatch(/prohibited|Do not/);
  expect(row.body.context.designReview.status).toContain('Clarification');
  expect(row.body.context.unresolved.join()).toContain('input');
  expect(row.body.context.validation.ready).toBe(false);
  expect(row.body.specification).toBeNull();
  expect(row.body.authorization).toBeNull();
  await expect(generate()).rejects.toThrow();
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
});
it('exports and restores exactly the previewed clarification bytes, with no authority', async () => {
  await setup(false);
  const row = await createRequest(ctx, key(), clarification);
  await expect(downloadRequest(ctx, [row], row, json(row.body) + ' ')).rejects.toThrow();
  const result = await downloadRequest(ctx, [row], row, json(row.body));
  expect(hash(result.text)).toBe(row.sha256);
  expect(result.text).toBe(json(row.body));
  const p = await save([...result.history]);
  expect(p.snapshot.handoffs![0]?.exports[0]?.requestSha256).toBe(row.sha256);
  expect(p.snapshot.model.active).toBe(1);
  expect(p.snapshot.planning).toBeUndefined();
});
it('requires a separate implementation specification review and explicit authorization', async () => {
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
  const e = await generate();
  expect(e.content.visual?.binding.designId).toBe(design.id);
  expect(e.content.visual?.binding.contentDigest).toBe(latest(design).reviews[1]?.contentDigest);
  expect(e.content.proposals).toBeNull();
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
  const inspected = await decide(ctx, [e], e, 'review', 'Synthetic', 'Scoped');
  ctx.specifications = [inspected];
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
});
it('reuses technical choices, scope, verification, exact review and explicit authorization from MVP 20', async () => {
  const e = await authorize();
  const signed = await createRequest(ctx, key(), implementation);
  const exported = await downloadRequest(ctx, [signed], signed, json(signed.body));
  expect(signed.body.formatVersion).toBe('0.2');
  expect(signed.body.specification?.sha256).toBe(e.sha256);
  expect(signed.body.authorization).toEqual(e.authorization);
  expect(signed.body.specification?.review).toEqual(e.review);
  expect(signed.body.specification?.verification).toHaveLength(2);
  expect(signed.body.specification?.requirements.some((n) => n.source === 'CMP-023')).toBe(true);
  expect(hash(exported.text)).toEqual(signed.sha256);
  const reopened = await save([...exported.history]);
  expect(reopened.snapshot.handoffs?.[0]?.body).toEqual(signed.body);
});
it('prevents out-of-scope declaration removal or a substituted feature origin', async () => {
  const initial = visualScope(design, latest(design));
  await expect(draft(ctx, { ...initial, elements: [] }, [])).rejects.toThrow();
  await expect(
    createRequest({ ...ctx, projectId: 'PRJ-synthetic-b' }, key(), clarification),
  ).rejects.toThrow();
  await expect(createRequest(ctx, { ...key(), version: 2 }, clarification)).rejects.toThrow();
});
it('locks old implementation downloads on regeneration, while keeping historical records readable', async () => {
  const e = await authorize(),
    r = await createRequest(ctx, key(), implementation);
  const preview = json(r.body);
  await generate(e);
  await expect(downloadRequest(ctx, [r], r, preview)).rejects.toThrow();
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
  expect(json((await save([r])).snapshot.handoffs![0]!.body)).toBe(preview);
});
it('blocks review replay after saved design edits and keeps historical authorization', async () => {
  await authorize();
  const r = await createRequest(ctx, key(), implementation);
  const c = structuredClone(latest(design).content);
  c.objective = 'Alternate choice';
  const next = revise(design, design, c, findings(design));
  ctx.visualDesigns = [next];
  await expect(checkActive(ctx, r)).rejects.toThrow();
  await expect(createRequest(ctx, key(), implementation)).rejects.toThrow();
  expect((await save([r])).snapshot.handoffs![0]!.sha256).toBe(r.sha256);
});
it('rejects a changed base before preparing or downloading either purpose', async () => {
  await authorize();
  const r = await createRequest(ctx, key(), implementation);
  const other = { ...ctx, model: { ...ctx.model, active: null } };
  await expect(checkActive(other, r)).rejects.toThrow();
  await expect(createRequest(other, key(), clarification)).rejects.toThrow();
  await expect(
    createRequest(
      { ...ctx, visualDesigns: [{ ...design, digest: 'a'.repeat(64) }] },
      key(),
      implementation,
    ),
  ).rejects.toThrow();
});
it('filters private values without discarding policy limits', () => {
  const values = protect({
    password: 'unsafe',
    terms: [
      'secret=hidden',
      'https://service.corp',
      'session_id=private',
      'Bearer unsafe',
      'User: Alice',
      'API_KEY=not_public',
      'dev@example.org',
      'C:\\Users\\developer',
      'Never log passwords, tokens or authentication data.',
    ],
  });
  expect(JSON.stringify(values)).not.toMatch(
    /hidden|unsafe|service.corp|private|Alice|not_public|example.org|developer/,
  );
  expect(values.terms.at(-1)).toMatch(/Never log/);
});
it('masks authorization headers and keeps unrelated declarations readable', () => {
  expect(protect(['Bearer abcdef123456', 'Only local navigation.'])).toEqual([
    '[redacted]',
    'Only local navigation.',
  ]);
});
it('blocks withheld contract information from the authority path and marks missing evidence', async () => {
  const c = structuredClone(latest(design).content);
  c.components[0]!.constraints = 'Never log passwords.\napi_key=local_only';
  const d = revise(design, design, c, findings(design));
  ctx.visualDesigns = [d];
  const r = await createRequest(ctx, { id: d.id, version: 2 }, clarification);
  expect(json(r.body)).not.toContain('local_only');
  expect(json(r.body)).toContain('Never log passwords.');
  expect(r.body.context.withheld).toBe(true);
  expect(r.body.context.approved).toBe(false);
});
it('rejects changed JSON, changed export references and unbound approvals atomically', async () => {
  const signed = await createRequestAfterApproval(),
    result = await downloadRequest(ctx, [signed], signed, json(signed.body));
  const file = await save([...result.history]);
  const p = JSON.parse(await file.blob.text());
  const entry = p.artifacts.find((v: { sha256: string }) => v.sha256 === signed.sha256);
  const before = JSON.stringify(p);
  for (const edit of [
    (obj: any) => (obj.purpose = clarification),
    (obj: any) => (obj.authorization.actor = 'Another reviewer'),
    (obj: any) => (obj.context.binding.version = 17),
    (obj: any) => (obj.context.proposal.content.objective = 'other data'),
    (obj: any) => (obj.context.designReview.events[0].contentDigest = 'b'.repeat(64)),
  ]) {
    const input = JSON.parse(before);
    const artifact = input.artifacts.find((a: any) => a.sha256 === entry.sha256);
    const value = JSON.parse(Buffer.from(artifact.base64, 'base64').toString('utf8'));
    edit(value);
    const bytes = Buffer.from(json(value));
    artifact.base64 = bytes.toString('base64');
    artifact.byteSize = bytes.length;
    artifact.sha256 =
      input.designHandoffs.records[0].sha256 =
      input.designHandoffs.records[0].exports[0].requestSha256 =
        hash(bytes);
    input.designHandoffs.historySha256 = hash(json(input.designHandoffs.records));
    await expect(readProjectPackage(new Blob([JSON.stringify(input)]))).rejects.toThrow();
  }
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const workspace = TestBed.inject(ProjectWorkspaceStore);
  expect(await workspace.open(new File([file.blob], file.filename), () => true)).toBe(true);
  const currentProject = workspace.project();
  p.designHandoffs.records[0].exports[0].requestSha256 = 'b'.repeat(64);
  expect(await workspace.open(new File([JSON.stringify(p)], 'broken.json'), () => true)).toBe(
    false,
  );
  expect(workspace.project()).toBe(currentProject);
});
async function createRequestAfterApproval() {
  await authorize();
  return createRequest(ctx, key(), implementation);
}

// Exercise the return path using the same real design and specification setup as the handoff.
const encoded = (input: unknown) => new TextEncoder().encode(JSON.stringify(input));
const assessment = (h: Handoff, decision: Decision = 'Review accepted') => ({
  developer: 'Synthetic reviewer',
  decision,
  rationale: 'Review limited to the reported navigation scope.',
  findings: [] as string[],
  items: h.body.specification!.requirements.map((r) => ({
    requirement: r.id,
    decision,
    finding: '',
  })),
});
function complete(h: Handoff) {
  const r = template(h);
  const evidence = ['E1'],
    requirements = r.coverage.map((c) => c.id),
    scenarios = r.verification.map((v) => v.id);
  return {
    ...r,
    status: 'successful',
    summary: 'Synthetic pagination report only.',
    evidence: [{ id: 'E1', reference: 'Simulated boundary states.' }],
    coverage: r.coverage.map((c) => ({ ...c, status: 'implemented', evidence })),
    changes: [
      {
        id: 'C1',
        action: 'modified',
        file: 'ui/control.ts',
        components: h.body.context.proposal.content.components.map((c) => c.id),
        requirements,
        description: 'Local navigation state.',
        evidence,
      },
    ],
    tests: [
      {
        id: 'T1',
        action: 'added',
        description: 'Boundary states.',
        scenarios,
        requirements,
        evidence,
      },
    ],
    verification: r.verification.map((v) => ({
      ...v,
      status: 'passed',
      actual: 'Simulated expected boundary.',
      evidence,
    })),
  };
}

const portable = (h: Handoff, rows: Attempts) =>
  writeProjectPackage(
    saved.project,
    saved.model,
    ctx.planning,
    ctx.designs,
    ctx.specifications,
    ctx.visualDesigns,
    [h],
    rows,
  );

it('blocks even a forged set of accepted assessments for a failed report without modifying history', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h),
    rows = await importResult([], h, encoded(r)),
    a = rows[0]!;
  const prior = json(rows),
    vote = assessment(h),
    matrix = compare(h, a.report);
  expect(matrix.blockers.join()).toContain('failed');
  expect(eligibility(matrix, true, vote).items.every((xs) => xs.length)).toBe(true);
  await expect(assess(ctx, rows, a, vote)).rejects.toThrow(/failed/);
  await expect(assess(ctx, rows, a, { ...vote, decision: 'Rejected' })).rejects.toThrow();
  expect(json(rows)).toBe(prior);
  let previous = rows;
  for (const d of ['Clarification needed', 'Changes requested', 'Rejected'] as const)
    previous = await assess(ctx, previous, previous[0]!, assessment(h, d));
  expect(previous[0]!.reviews).toHaveLength(3);
  expect(json(rows)).toBe(prior);
});

it('checks mandatory report inputs independently instead of trusting a successful status', async () => {
  const h = await createRequestAfterApproval(),
    r = complete(h);
  const edits: Record<string, unknown>[] = [
    { status: 'partial' },
    { status: 'failed' },
    { coverage: [] },
    { changes: [] },
    { tests: [] },
    { verification: [] },
    { coverage: r.coverage.map((c) => ({ ...c, status: 'partial' })) },
    { coverage: r.coverage.map((c) => ({ ...c, evidence: [] })) },
    { changes: [{ ...r.changes[0], components: ['OUTSIDE'] }] },
    { changes: [{ ...r.changes[0], requirements: [] }] },
    { changes: [{ ...r.changes[0], evidence: [] }] },
    { tests: [{ ...r.tests[0], evidence: [] }] },
    { tests: [{ ...r.tests[0], requirements: [], scenarios: [] }] },
    { verification: r.verification.map((v) => ({ ...v, status: 'notRun' })) },
    { verification: r.verification.map((v) => ({ ...v, evidence: [] })) },
    {
      deviations: [
        { id: 'D1', description: 'Additional service.', requirements: [], changes: ['C1'] },
      ],
    },
  ];
  for (const change of edits) {
    const rows = await importResult([], h, encoded({ ...r, ...change }));
    await expect(assess(ctx, rows, rows[0]!, assessment(h))).rejects.toThrow();
    expect(rows[0]!.reviews).toHaveLength(0);
  }
});

it('checks the affected requirement independently and refuses outstanding developer findings', async () => {
  const h = await createRequestAfterApproval(),
    r = complete(h);
  const rows = await importResult([], h, encoded({ ...r, coverage: r.coverage.slice(1) })),
    a = rows[0]!,
    vote = assessment(h);
  const gate = eligibility(compare(h, a.report), true, vote);
  expect(gate.items[0]?.length).toBeGreaterThan(0);
  expect(gate.items[1]).toEqual([]);
  const mixed = assessment(h, 'Changes requested');
  mixed.items[0]!.decision = 'Review accepted';
  await expect(assess(ctx, rows, a, mixed)).rejects.toThrow();
  mixed.items[0]!.decision = 'Changes requested';
  mixed.items[1]!.decision = 'Review accepted';
  expect((await assess(ctx, rows, a, mixed))[0]!.reviews).toHaveLength(1);
  const good = await importResult([], h, encoded(r));
  await expect(
    assess(ctx, good, good[0]!, { ...vote, findings: ['Open boundary issue'] }),
  ).rejects.toThrow();
  vote.items[0]!.finding = 'Unresolved gap';
  await expect(assess(ctx, good, good[0]!, vote)).rejects.toThrow();
});

it('allows a complete, current review with advisory-only information and preserves original evidence claims', async () => {
  const h = await createRequestAfterApproval(),
    r = complete(h);
  const rows = await importResult(
    [],
    h,
    encoded({
      ...r,
      evidence: [...r.evidence, { id: 'NOTE', reference: 'Optional background.' }],
      questions: ['Use a shorter title later?'],
    }),
  );
  const a = rows[0]!,
    matrix = compare(h, a.report);
  expect(matrix.blockers).toEqual([]);
  expect(matrix.advisories).toHaveLength(2);
  const approved = await assess(ctx, rows, a, assessment(h));
  expect(approved[0]!.reviews[0]!.decision).toBe('Review accepted');
  expect(approved[0]!.bytes).toBe(a.bytes);
});

it('restores a pre-guard failed acceptance verbatim without making it eligible', async () => {
  const h = await createRequestAfterApproval(),
    rows = await importResult([], h, encoded(template(h))),
    a = rows[0]!;
  const record = {
    ...assessment(h),
    timestamp: new Date().toISOString(),
    resultSha256: a.sha256,
    requestSha256: h.sha256,
    specificationSha256: a.report.binding.specificationSha256,
  };
  const original = [{ ...a, reviews: [record] }];
  const out = await readProjectPackage((await portable(h, original)).blob);
  const restored = out.attempts![0]!;
  expect(restored.reviews).toEqual(original[0]!.reviews);
  expect(Buffer.from(restored.bytes)).toEqual(Buffer.from(a.bytes));
  expect(eligibility(compare(h, restored.report), true, record).invalid).toBe(true);
  await expect(assess(ctx, out.attempts!, restored, assessment(h))).rejects.toThrow();
});

it('compares isolated reported coverage without changing adopted content or execution', async () => {
  const h = await createRequestAfterApproval(),
    report = template(h),
    before = current(ctx).model.text,
    snapshot = json(h);
  report.status = 'successful';
  report.coverage.forEach((c) => (c.status = 'implemented'));
  const bytes = encoded(report),
    rows = await importResult([], h, bytes),
    a = rows[0]!;
  expect(a.sha256).toBe(hash(Buffer.from(bytes)));
  expect(compare(h, a.report).requirements.every((x) => x.coverage?.status === 'implemented')).toBe(
    true,
  );
  expect(compare(h, a.report).risks.length).toBeGreaterThan(0);
  expect(a.reviews.length).toBe(0);
  await expect(assess(ctx, rows, a, assessment(h))).rejects.toThrow();
  expect(a.reviews).toHaveLength(0);
  expect(current(ctx).model.text).toBe(before);
  expect(json(h)).toBe(snapshot);
});

it('flags missing coverage, unknown components, orphan files and evidence gaps for a partial submission', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h);
  const input = {
    ...r,
    status: 'partial',
    coverage: r.coverage.slice(1),
    verification: [],
    changes: [
      {
        id: 'CH-1',
        action: 'modified',
        file: 'ui/control.ts',
        components: ['OUTSIDE'],
        requirements: [],
        description: 'Unrelated change.',
        evidence: [],
      },
    ],
    deviations: [
      { id: 'D-1', description: 'Boundary expanded.', requirements: [], changes: ['CH-1'] },
    ],
  };
  const rows = await importResult([], h, encoded(input));
  const matrix = compare(h, rows[0]!.report);
  expect(matrix.requirements[0]!.coverage).toBeUndefined();
  expect(matrix.scenarios.every((s) => !s.execution)).toBe(true);
  expect(matrix.risks.join()).toContain('OUTSIDE');
  expect(matrix.risks.join()).toContain('Boundary expanded.');
});

it('rejects clarification-only reports and absent original authorization', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h),
    other = await createRequest(ctx, key(), clarification);
  await expect(importResult([], other, encoded(r))).rejects.toThrow();
  await expect(importResult([], { ...h, sha256: 'f'.repeat(64) }, encoded(r))).rejects.toThrow();
  await expect(
    importResult([], { ...h, body: { ...h.body, authorization: null } }, encoded(r)),
  ).rejects.toThrow();
  expect(await authority(ctx, other)).toContain('Invalid');
});
it('requires exact equality for every version, identity and digest', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h);
  for (const [k, v] of Object.entries(r.binding)) {
    const value = typeof v === 'string' ? v + 'x' : v + 1;
    await expect(
      importResult([], h, encoded({ ...r, binding: { ...r.binding, [k]: value } })),
    ).rejects.toThrow();
  }
});
it('fails closed on unknown references, duplicates, malformed bytes and undeclared properties', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h);
  for (const patch of [
    { type: 'other' },
    { formatVersion: '0.3' },
    { summary: null },
    { rawCode: 'withheld' },
    { coverage: undefined },
    { status: 'verified' },
    { coverage: [r.coverage[0], r.coverage[0]] },
    { coverage: [{ ...r.coverage[0], id: 'UNKNOWN' }] },
    { verification: [{ ...r.verification[0], id: 'unknown' }] },
    { coverage: [{ ...r.coverage[0], evidence: ['absent'] }] },
  ]) {
    await expect(importResult([], h, encoded({ ...r, ...patch }))).rejects.toThrow();
  }
  for (const bytes of [
    new Uint8Array([255]),
    new Uint8Array(2000001),
    new TextEncoder().encode('{"type":"bad",' + JSON.stringify(r).slice(1)),
  ])
    await expect(importResult([], h, bytes)).rejects.toThrow();
});
it('withholds sensitive and executable text at ingress including nested notes and review fields', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h);
  for (const v of [
    'password=synthetic',
    'Authorization: Bearer abcdef123',
    'https://private.internal/path',
    '<script>blocked</script>',
    'javascript:alert(1)',
    'runtime value: synthetic',
  ]) {
    await expect(importResult([], h, encoded({ ...r, assumptions: [v] }))).rejects.toThrow();
  }
  const rows = await importResult([], h, encoded(complete(h)));
  await expect(
    assess(ctx, rows, rows[0]!, { ...assessment(h), rationale: 'password=synthetic' }),
  ).rejects.toThrow();
});
it('keeps acceptance on its exact attempt and locks historical resubmission', async () => {
  const h = await createRequestAfterApproval(),
    r = complete(h),
    initial = await importResult([], h, encoded(r));
  const signed = await assess(ctx, initial, initial[0]!, assessment(h));
  await expect(importResult(signed, h, encoded(r))).rejects.toThrow();
  const rows = await importResult(signed, h, encoded(template(h)));
  expect(superseded(rows, rows[0]!)).toBe(true);
  expect(rows[1]!.reviews).toEqual([]);
  await expect(assess(ctx, rows, rows[0]!, assessment(h))).rejects.toThrow();
  expect(rows[0]!.reviews[0]!.resultSha256).toBe(rows[0]!.sha256);
});
it('rejects current acceptance after specification regeneration, base or design change', async () => {
  const e = await authorize(),
    h = await createRequest(ctx, key(), implementation),
    rows = await importResult([], h, encoded(complete(h)));
  expect(await authority(ctx, h)).toContain('Current');
  const c = structuredClone(latest(design).content);
  c.objective = 'Another design';
  const replacement = revise(design, design, c, findings(design));
  for (const env of [
    { ...ctx, model: { ...ctx.model, active: null } },
    { ...ctx, visualDesigns: [replacement] },
    { ...ctx, specifications: [{ ...e, authorization: undefined }] },
  ]) {
    await expect(assess(env, rows, rows[0]!, assessment(h))).rejects.toThrow();
  }
  await generate(e);
  await expect(assess(ctx, rows, rows[0]!, assessment(h))).rejects.toThrow();
  const restored = await readProjectPackage((await portable(h, rows)).blob);
  expect(restored.specifications![1]?.authorization).toBeUndefined();
  expect(restored.attempts![0]!.reviews).toEqual([]);
});
it('requires developer identity, review scope and complete version-bound item assessments', async () => {
  const h = await createRequestAfterApproval(),
    rows = await importResult([], h, encoded(complete(h)));
  for (const patch of [
    { developer: ' ' },
    { rationale: '' },
    { items: [] },
    { items: assessment(h, 'Rejected').items },
  ]) {
    await expect(assess(ctx, rows, rows[0]!, { ...assessment(h), ...patch })).rejects.toThrow();
  }
});
it('round trips original CRLF bytes, ordered decisions and digests without reserializing the agent report', async () => {
  const h = await createRequestAfterApproval(),
    bytes = new TextEncoder().encode(
      JSON.stringify(complete(h), null, 2).replaceAll('\n', '\r\n') + '\r\n',
    );
  let rows = await importResult([], h, bytes);
  for (const action of [
    'Clarification needed',
    'Changes requested',
    'Rejected',
    'Review accepted',
  ] as const)
    rows = await assess(ctx, rows, rows[0]!, assessment(h, action));
  const file = await portable(h, rows),
    out = await readProjectPackage(file.blob);
  expect(out.attempts![0]!.reviews).toEqual(rows[0]!.reviews);
  expect(Buffer.from(out.attempts![0]!.bytes)).toEqual(Buffer.from(bytes));
  expect(out.handoffs![0]!.body).toEqual(h.body);
  expect(out.model.history[0]!.model.text).toBe(saved.model.history[0]!.model.text);
  expect(out.specifications).toEqual(ctx.specifications);
});
it('rejects a damaged result, invalid artifact reference or substituted review before workspace replacement', async () => {
  const h = await createRequestAfterApproval(),
    initial = await importResult([], h, encoded(complete(h))),
    rows = await assess(ctx, initial, initial[0]!, assessment(h));
  const file = await portable(h, rows),
    text = await file.blob.text();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const workspace = TestBed.inject(ProjectWorkspaceStore);
  expect(await workspace.open(new File([file.blob], file.filename), () => true)).toBe(true);
  const project = workspace.project();
  for (const kind of ['bytes', 'link', 'event', 'history', 'missing']) {
    const p = JSON.parse(text),
      m = p.implementationResults,
      record = m.records[0];
    if (kind === 'bytes')
      p.artifacts.find((x: { sha256: string }) => x.sha256 === record.resultSha256).base64 = 'AA==';
    if (kind === 'link') record.requestSha256 = 'a'.repeat(64);
    if (kind === 'event') record.reviews[0].specificationSha256 = '0'.repeat(64);
    if (kind === 'history') record.reviews[0].rationale = 'tampered';
    if (kind === 'missing') delete p.implementationResults;
    if (kind === 'event' || kind === 'link') m.historySha256 = hash(json(m.records));
    expect(await workspace.open(new File([JSON.stringify(p)], 'broken.json'), () => true)).toBe(
      false,
    );
    expect(workspace.project()).toBe(project);
  }
});
it('renders authorized requirement gaps, rejects an invalid file atomically and persists a scoped assessment through the workspace', async () => {
  const h = await createRequestAfterApproval(),
    file = await save([h]);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap({
              project: ctx.projectId,
              request: h.sha256,
              design: design.id,
              version: 1,
            }),
          },
        },
      },
    ],
  });
  const store = TestBed.inject(ProjectWorkspaceStore);
  expect(await store.open(new File([file.blob], file.filename), () => true)).toBe(true);
  const fixture = TestBed.createComponent(ImplementationReview),
    component = fixture.componentInstance;
  const root: HTMLElement = fixture.nativeElement;
  fixture.detectChanges();
  await fixture.whenStable();
  const submit = async (input: unknown) => {
    const f = new File([encoded(input)], 'result.json', { type: 'application/json' });
    const upload = root.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(upload, 'files', { value: [f], configurable: true });
    upload.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(component.busy()).toBe(false));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const before = store.project(),
    r = template(h);
  await submit({ ...r, formatVersion: 'bad' });
  expect(store.project()).toBe(before);
  await submit({ ...r, status: 'partial', coverage: [] });
  expect(root.textContent).toContain('Missing coverage');
  expect(root.textContent).toContain('Review acceptance unavailable');
  const accepts = () =>
    Array.from(root.querySelectorAll<HTMLOptionElement>('select option[value="Review accepted"]'));
  expect(accepts().length).toBe(h.body.specification!.requirements.length + 1);
  expect(accepts().every((o) => o.disabled)).toBe(true);
  expect(root.textContent).toContain(h.body.specification!.requirements[0]!.statement);
  expect(root.textContent).toContain(h.body.specification!.verification[0]!.expectedBehaviour);
  expect(store.project()?.attempts).toHaveLength(1);
  const setField = (selector: string, value: string) => {
    const t = root.querySelector(selector) as HTMLInputElement;
    t.value = value;
    t.dispatchEvent(new Event('input', { bubbles: true }));
  };
  setField('section:last-of-type input', 'Local fixture developer');
  setField('textarea', 'Please account for missing requirements.');
  fixture.detectChanges();
  const button = Array.from(root.querySelectorAll('button')).find(
    (t) => t.textContent.trim() === 'Record review',
  )!;
  expect(button.disabled).toBe(false);
  button.click();
  await vi.waitFor(() => expect(store.project()?.attempts?.[0]?.reviews).toHaveLength(1));
  expect(store.project()?.attempts?.[0]?.reviews[0]!.decision).toBe('Clarification needed');
  expect(store.dirty()).toBe(true);
  await submit(template(h));
  expect(accepts().every((o) => o.disabled)).toBe(true);
  component.items = assessment(h).items;
  component.decision = 'Review accepted';
  component.developer = 'Synthetic reviewer';
  component.rationale = 'Negative control';
  fixture.detectChanges();
  expect(button.disabled).toBe(true);
  const unchanged = store.project();
  await component.update();
  expect(store.project()).toBe(unchanged);
  component.reset();
  await submit(complete(h));
  expect(accepts().at(-1)?.disabled).toBe(true);
  expect(
    accepts()
      .slice(0, -1)
      .every((o) => !o.disabled),
  ).toBe(true);
  for (const select of Array.from(root.querySelectorAll<HTMLSelectElement>('article select'))) {
    select.value = 'Review accepted';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  fixture.detectChanges();
  expect(component.guard().blockers).toEqual([]);
  expect(accepts().at(-1)?.disabled).toBe(false);
  const assessmentFinding = root.querySelector('article input') as HTMLInputElement;
  assessmentFinding.value = 'Unresolved boundary mapping';
  assessmentFinding.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
  expect(accepts()[0]?.disabled).toBe(true);
  expect(accepts().at(-1)?.disabled).toBe(true);
  assessmentFinding.value = '';
  assessmentFinding.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
  expect(accepts().at(-1)?.disabled).toBe(false);
  const outstanding = root.querySelectorAll('textarea')[1]!;
  outstanding.value = 'Pending developer assessment';
  outstanding.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
  expect(accepts().at(-1)?.disabled).toBe(true);
  component.reset();
  expect(component.latest()).toBeUndefined();
  expect(component.items.every((x) => x.finding === '')).toBe(true);
});

it('treats a failed submission as an unverified outcome and retains every original scenario status', async () => {
  const h = await createRequestAfterApproval(),
    initial = json(h.body.specification!.verification),
    r = template(h);
  const input = {
    ...r,
    summary: 'Implementation halted at the page boundary.',
    agent: { name: 'Synthetic fixture' },
    questions: ['Retry locally?'],
    decisions: ['Confirm page count.'],
  };
  const [attempt] = await importResult([], h, encoded(input));
  expect(attempt!.report.status).toBe('failed');
  expect(compare(h, attempt!.report).risks.join()).toContain('Retry locally?');
  expect(json(h.body.specification!.verification)).toBe(initial);
});
it('accepts a legacy 0.1 implementation binding without altering the handoff or existing exports', async () => {
  const h = await createRequestAfterApproval();
  const body = { ...h.body, formatVersion: '0.1', context: await designInput(ctx, key()) };
  const legacy = { body, sha256: hash(json(body)), exports: [] };
  const savedRequest = await downloadRequest(ctx, [legacy], legacy, json(body));
  const ctxRows = await importResult([], savedRequest.history[0]!, encoded(template(legacy)));
  const file = await portable(savedRequest.history[0]!, ctxRows);
  const restored = await readProjectPackage(file.blob);
  expect(restored.handoffs).toEqual(savedRequest.history);
  expect(restored.attempts![0]!.request.body.formatVersion).toBe('0.1');
  expect(await authority(ctx, restored.attempts![0]!.request)).toContain('Current');
});

it('treats a list of claims without verification and scope evidence as a review gap', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h);
  const input = {
    ...r,
    agent: { name: 'Example', provider: 'Offline' },
    evidence: [{ id: 'P1', reference: 'Page states' }],
    changes: [
      {
        id: 'C1',
        action: 'modified',
        file: 'ui/control.ts',
        components: [r.coverage.at(-1)!.id],
        requirements: r.coverage.map((x) => x.id),
        description: 'Changed selection.',
        evidence: [],
        repository: 'demo',
        commit: 'abcdeff',
      },
    ],
    tests: [
      {
        id: 'T1',
        action: 'modified',
        description: 'Boundary check.',
        scenarios: [],
        requirements: [],
        evidence: [],
      },
    ],
  };
  const [row] = await importResult([], h, encoded(input));
  const matrix = compare(h, row!.report);
  for (const id of ['P1', 'C1', 'T1']) expect(matrix.risks.join()).toContain(id);
  expect(row!.report.changes[0]!.commit).toBe('abcdeff');
});

it('refuses fabricated review authority after the authorization itself is invalidated', async () => {
  const h = await createRequestAfterApproval(),
    r = template(h),
    rows = await importResult([], h, encoded(r));
  const next = {
    ...ctx,
    specifications: ctx.specifications.map((v) => ({ ...v, authorization: undefined })),
  };
  expect(await authority(next, h)).toContain('Stale');
  await expect(assess(next, rows, rows[0]!, assessment(h))).rejects.toThrow();
  expect(rows[0]!.reviews).toEqual([]);
});

async function feedbackSetup() {
  const h = await createRequestAfterApproval(),
    attempts = await importResult([], h, encoded(complete(h)));
  const rows = await assess(ctx, attempts, attempts[0]!, assessment(h));
  const env: FeedbackContext = { ...ctx, attempts: rows, feedback: [] },
    a = rows[0]!;
  const f = await prepareFeedback(env, a, 'synthetic');
  return { h, a, f, env: { ...env, feedback: [f] } };
}
const syntheticSource = new TextEncoder().encode(
  [
    'Solution: [SIMULATED] pagination',
    'Projects:',
    'Project: Synthetic',
    '  Namespace: Local',
    '    Class: Boundary',
    '      Property: ui/control.ts | The local boundary state uses the page number.',
  ].join('\n'),
);
async function analysisFixture(f: Feedback, a: Attempts[number]) {
  const response = {
    type: 'jframework.post-implementation-analysis',
    formatVersion: '0.1',
    requestSha256: f.requestSha256,
    sourceSha256: await sha256(syntheticSource),
    observations: [
      {
        id: 'OBS-020',
        action: 'add',
        change: 'C1',
        component: a.request.body.context.proposal.content.components[0]!.id,
        file: 'ui/control.ts',
        references: ['RULE-020'],
        line: 6,
        statement: 'The local boundary state uses the page number.',
        assessment: 'confirmed',
      },
    ],
    limitations: [],
  };
  return { response, bytes: encoded(response) };
}
const reviewer25 = {
  developer: 'Synthetic reviewer',
  rationale: 'Compared local state only with the rule and both proposed scenarios.',
  checked: ['OBS-020'],
  acknowledged: true,
  decision: decisions25[0],
};
it('binds a read-only request to a current eligible review without adopting claims', async () => {
  const { env, f, a } = await feedbackSetup();
  const packet = await requestArtifact(a, f);
  expect(hash(packet.text)).toBe(f.requestSha256);
  expect(packet.request.binding.resultSha256).toBe(a.sha256);
  expect(packet.request.binding.reviewSha256).toBe(hash(json(a.reviews[0]!)));
  expect(env.model.history.length).toBe(1);
  expect(packet.text).not.toContain('SOURCE BEGIN');
});
it('inspects independent simulated post-analysis without modifying a baseline rule', async () => {
  const { env, f, a } = await feedbackSetup();
  const r = await attachAnalysis(f, (await analysisFixture(f, a)).bytes, syntheticSource);
  const m = await reconciliation(env, r);
  expect(m.blocked).toEqual([]);
  expect(m.trace).toEqual(['OBS-020']);
  expect(env.model.history.length).toBe(1);
});

async function prepared25() {
  const { env, f, a } = await feedbackSetup();
  const r = await attachAnalysis(f, (await analysisFixture(f, a)).bytes, syntheticSource);
  const reviewed = await reviewFeedback({ ...env, feedback: [r] }, r, reviewer25);
  return { r, reviewed, env: { ...env, feedback: [reviewed] }, a };
}
it('requires a separate controlled adoption, reloads the full chain and blocks duplicates and history tampering', async () => {
  const { env, reviewed, a } = await prepared25();
  const prev = current(ctx).model.text;
  const decision = () =>
    adoption(
      env,
      reviewed,
      'Synthetic developer',
      'Recorded simulated availability only.',
      true,
      true,
      true,
    );
  await expect(
    adoption(env, reviewed, 'Developer', 'Review still required.', true, true, false),
  ).rejects.toThrow();
  const result = await decision();
  const models = new ModelStore();
  models.restoreSession(ctx.model);
  expect(models.commitRevision(models.revision(), result.model, result.change)).toBe(true);
  const session = models.session(),
    record = { ...reviewed, adoption: result.record },
    next = { ...env, model: session, feedback: [record] };
  await expect(
    adoption(next, record, 'Developer', 'No duplicate allowed.', true, true, true),
  ).rejects.toThrow();
  expect(session.history).toHaveLength(2);
  expect(session.history[0]!.model.text).toBe(prev);
  const { technicalFindings, ...after } = JSON.parse(session.history[1]!.model.text);
  expect(after).toEqual(JSON.parse(prev));
  expect(technicalFindings[0]!.origin).toBe(record.id);
  const portable = await writeProjectPackage(
    saved.project,
    session,
    ctx.planning,
    ctx.designs,
    ctx.specifications,
    ctx.visualDesigns,
    [a.request],
    env.attempts,
    [record],
  );
  const restored = await readProjectPackage(portable.blob);
  expect(restored.model.active).toBe(2);
  expect(restored.implementationFeedback?.[0]?.adoption).toEqual(result.record);
  const raw = JSON.parse(await portable.blob.text());
  raw.implementationFeedback.records[0].adoption.reviewSha256 = 'f'.repeat(64);
  raw.implementationFeedback.historySha256 = hash(json(raw.implementationFeedback.records));
  await expect(readProjectPackage(new Blob([JSON.stringify(raw)]))).rejects.toThrow();
});
it('refuses unsuccessful, unassessed, non-accepted and superseded attempts', async () => {
  const { a, env, f } = await feedbackSetup();
  const failed = (await importResult([], a.request, encoded(template(a.request))))[0]!;
  for (const row of [
    failed,
    { ...a, reviews: [] },
    { ...a, reviews: [{ ...a.reviews[0]!, decision: 'Rejected' as const }] },
  ]) {
    await expect(prepareFeedback({ ...env, attempts: [row] }, row, 'synthetic')).rejects.toThrow();
  }
  await expect(assertCurrent({ ...env, attempts: [a, failed] }, a, f)).rejects.toThrow();
  await expect(
    assertCurrent(
      { ...env, attempts: [{ ...a, bytes: encoded({}) }] },
      { ...a, bytes: encoded({}) },
    ),
  ).rejects.toThrow();
  await expect(
    assertCurrent({ ...env, model: { ...ctx.model, active: null } }, a, f),
  ).rejects.toThrow();
});
it('guards contradictions, unexpected edits, missing proof, unknown scope and protected decision removal', async () => {
  const { env, f, a } = await feedbackSetup(),
    { response } = await analysisFixture(f, a);
  for (const patch of [
    { assessment: 'contradiction' },
    { assessment: 'unexpected' },
    { assessment: 'missing' },
    { assessment: 'unconfirmed' },
    { action: 'remove', id: 'DEC-020' },
    { component: 'FOREIGN' },
    { references: ['DEC-020'] },
    { line: 90 },
    { file: 'outside.ts' },
    { action: 'add', id: 'RULE-020' },
  ]) {
    const candidate = await attachAnalysis(
      f,
      encoded({ ...response, observations: [{ ...response.observations[0], ...patch }] }),
      syntheticSource,
    );
    expect((await reconciliation(env, candidate)).blocked.length).toBeGreaterThan(0);
    await expect(
      reviewFeedback({ ...env, feedback: [candidate] }, candidate, reviewer25),
    ).rejects.toThrow();
  }
  expect(env.model.history.length).toBe(1);
});
it('requires a fresh exact analysis, evidence file, per-observation review and authorization at every step', async () => {
  const { env, f, a } = await feedbackSetup(),
    { response, bytes } = await analysisFixture(f, a);
  await expect(attachAnalysis(f, bytes)).rejects.toThrow();
  await expect(attachAnalysis(f, bytes, encoded({}))).rejects.toThrow();
  await expect(
    attachAnalysis(f, encoded({ ...response, requestSha256: 'c'.repeat(64) }), syntheticSource),
  ).rejects.toThrow();
  const r = await attachAnalysis(f, bytes, syntheticSource);
  await expect(
    reviewFeedback({ ...env, feedback: [r] }, r, { ...reviewer25, checked: [] }),
  ).rejects.toThrow();
  const replacement = await prepareFeedback(env, a, 'synthetic');
  await expect(assertCurrent({ ...env, feedback: [r, replacement] }, a, r)).rejects.toThrow();
});
it('keeps acceptance as history after a new specification and a new developer assessment', async () => {
  const { env, reviewed, a } = await prepared25();
  const rows = await assess(ctx, env.attempts, a, assessment(a.request, 'Changes requested'));
  await expect(assertCurrent({ ...env, attempts: rows }, rows[0]!, reviewed)).rejects.toThrow();
  await generate(ctx.specifications[0]);
  const stale = { ...env, specifications: ctx.specifications };
  await expect(
    adoption(stale, reviewed, 'Developer', 'Stale review.', true, true, true),
  ).rejects.toThrow();
  const reopened = await readProjectPackage(
    (
      await writeProjectPackage(
        saved.project,
        ctx.model,
        ctx.planning,
        ctx.designs,
        ctx.specifications,
        ctx.visualDesigns,
        [a.request],
        env.attempts,
        [reviewed],
      )
    ).blob,
  );
  expect(reopened.implementationFeedback?.[0]?.review).toEqual(reviewed.review);
  await expect(
    assertCurrent(
      { ...stale, feedback: reopened.implementationFeedback! },
      a,
      reopened.implementationFeedback![0],
    ),
  ).rejects.toThrow();
});
it('keeps unavailable source explicit and requires analysis before any candidate', async () => {
  const { env, a } = await feedbackSetup(),
    u = await prepareFeedback(env, a, 'unavailable');
  const response = {
    type: 'jframework.post-implementation-analysis',
    formatVersion: '0.1',
    requestSha256: u.requestSha256,
    sourceSha256: '',
    observations: [],
    limitations: ['Missing source.'],
  };
  const blocked = await attachAnalysis(u, encoded(response));
  expect((await reconciliation(env, blocked)).blocked.length).toBeGreaterThan(0);
  await expect(
    reviewFeedback({ ...env, feedback: [blocked] }, blocked, reviewer25),
  ).rejects.toThrow();
});

it.each([null, ...decisions25])(
  'records the rendered Outcome (%s) and restores it without adoption',
  async (choice) => {
    const { h, a, env, f } = await feedbackSetup();
    const candidate = await attachAnalysis(f, (await analysisFixture(f, a)).bytes, syntheticSource);
    const pack = (records: FeedbackContext['feedback']) =>
      writeProjectPackage(
        saved.project,
        ctx.model,
        ctx.planning,
        ctx.designs,
        ctx.specifications,
        ctx.visualDesigns,
        [h],
        env.attempts,
        records,
      );
    const file = await pack([candidate]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                project: ctx.projectId,
                request: h.sha256,
                result: a.sha256,
              }),
            },
          },
        },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    expect(await store.open(new File([file.blob], file.filename), () => true)).toBe(true);
    const fixture = TestBed.createComponent(ImplementationFeedback);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const button = (label: string) =>
      Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === label);
    const submit = button('Record reconciliation review')!;
    const section = submit.closest('section')!;
    const outcome = section.querySelector('select')!;
    const expected = choice ?? 'Accept observation';
    expect(outcome.selectedOptions[0]!.textContent.trim()).toBe('Accept observation');
    for (const field of section.querySelectorAll('input:not([type=checkbox]),textarea')) {
      const control = field as HTMLInputElement;
      control.value = control.tagName === 'TEXTAREA' ? reviewer25.rationale : reviewer25.developer;
      control.dispatchEvent(new Event('input'));
    }
    if (choice) {
      outcome.value = choice;
      outcome.dispatchEvent(new Event('change'));
    }
    expect(outcome.selectedOptions[0]!.textContent.trim()).toBe(expected);
    fixture.detectChanges();
    if (expected === decisions25[0]) expect(submit.disabled).toBe(true);
    section.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((x) => x.click());
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    submit.click();
    await vi.waitFor(() => expect(fixture.componentInstance.busy()).toBe(false));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const records = store.project()!.implementationFeedback!;
    expect(records[0]!.review?.decision).toBe(expected);
    expect(root.textContent).toContain(expected);
    expect(!!button('Adopt reviewed candidate')).toBe(expected === decisions25[0]);
    expect(store.models.session().history).toHaveLength(1);
    const reopened = await readProjectPackage((await pack(records)).blob);
    expect(reopened.implementationFeedback?.[0]?.review).toEqual(records[0]!.review);
    expect(reopened.model.active).toBe(1);
  },
);
