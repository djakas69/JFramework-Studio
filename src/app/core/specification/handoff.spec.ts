import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { webcrypto, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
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
