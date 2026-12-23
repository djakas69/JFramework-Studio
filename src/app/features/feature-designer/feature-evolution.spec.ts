import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { importAdoptionReview } from '../../core/ai-workspace/adoption/adoption-input';
import { AdoptionStore } from '../../core/ai-workspace/adoption/adoption-store';
import { prepareAdoptionProposal } from '../../core/ai-workspace/adoption/adoption-proposal';
import { deterministicEvolutionText } from '../../core/ai-workspace/reconciliation/deterministic-evolution';
import { deterministicProvider } from '../../core/ai-workspace/reconciliation/evolution-request';
import { reconciliationRequestId } from '../../core/ai-workspace/reconciliation/reconciliation-request';
import { importReviewReconciliationRequest } from '../../core/ai-workspace/reconciliation-review/review-request';
import { importReviewReconciliationResponse } from '../../core/ai-workspace/reconciliation-review/review-response';
import { analyzeReconciliation } from '../../core/ai-workspace/reconciliation-review/review-analysis';
import { reconciliationReviewExport } from '../../core/ai-workspace/reconciliation-review/review-export';
import { SemanticModel } from '../../core/model/semantic-model';
import { readProjectPackage, type ProjectDownload } from '../../core/project/project-package';
import { ProjectWorkspace } from '../projects/project-workspace';
import { FeatureDesigner } from './feature-designer';
import { FeatureEvolutionStore } from './feature-evolution-store';

const originalName = 'FEAT-001.candidate-model.json';
const reviewName = 'FEAT-001.model-reconciliation-review.v0.1.json';
const original = readFileSync('MVP/11/' + originalName, 'utf8');
const parentReview = readFileSync('MVP/13/' + reviewName, 'utf8');
const reconciled = readFileSync('MVP/13/FEAT-001.reconciled-candidate-model.json', 'utf8');
const baseRule = JSON.parse(reconciled).businessRules[1];
const change = {
  ruleId: 'BR-002',
  statement:
    baseRule.statement +
    '\nNever persist the authentication token through the Remember Login mechanism.',
  rationale: 'Make the existing persistence restriction explicitly cover authentication tokens.',
  scope: baseRule.scopeTarget as string,
};
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const confirm = () => true;

describe('Semantic feature evolution with the FEAT-001 project', () => {
  let flow: FeatureEvolutionStore;
  let semantic: SemanticModel;

  beforeEach(async () => {
    vi.stubGlobal('crypto', webcrypto);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    flow = TestBed.inject(FeatureEvolutionStore);
    semantic = TestBed.inject(SemanticModel);
    const { projects } = flow;
    const adoption = TestBed.inject(AdoptionStore);
    expect(await projects.models.importFile(new File([original], originalName))).toBe(true);
    expect(projects.create('WpfAlbasBook', '', true, confirm)).toBe(true);
    expect(await adoption.importFile(new File([parentReview], reviewName))).toBe(true);
    expect(await adoption.prepare()).toBe(true);
    adoption.acknowledgeIssues(true);
    adoption.authorizeReplacement(true);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(true);
  });

  afterEach(() => vi.unstubAllGlobals());

  async function prepare(): Promise<void> {
    expect(flow.start(change)).toBe(true);
    expect(flow.analyze()).toBe(true);
    expect(await flow.approveIntent(), flow.error()).toBe(true);
    expect(await flow.reconcile(), flow.error()).toBe(true);
    expect(
      flow.draft()!.review!.analysis.findings.filter(({ severity }) => severity === 'error'),
    ).toEqual([]);
  }

  async function accept(): Promise<void> {
    flow.assessDecision('Accepted');
    expect(await flow.acceptReview(), flow.error()).toBe(true);
  }

  async function save(): Promise<ProjectDownload> {
    let download: ProjectDownload | undefined;
    expect(
      await flow.projects.save((value) => {
        download = value;
      }),
      flow.projects.message()?.text,
    ).toBe(true);
    return download!;
  }

  it('uses the rendered designer to inspect, approve, reconcile, review and adopt without mutating R1 or R2', async () => {
    const fixture = TestBed.createComponent(FeatureDesigner);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      const button = [...root.querySelectorAll<HTMLButtonElement>('button')].find((item) =>
        item.textContent.trim().startsWith(label),
      );
      expect(button, label).toBeDefined();
      expect(button?.disabled, label).toBe(false);
      button!.click();
      fixture.detectChanges();
    };
    const { models } = flow.projects;
    const base = models.model();
    expect(root.textContent).toContain('FEAT-001');
    click('BR-002');
    expect(root.textContent).toContain('DI-001');
    expect(root.textContent).toContain('revision 13');
    expect(root.textContent).toContain('TEST-005');
    expect(root.textContent).toContain('TEST-006');
    click('Propose Requirement Change');
    const form = root.querySelector('form')!;
    const scope = form.querySelector('input')!;
    expect(scope.readOnly).toBe(true);
    expect(scope.value).toBe(baseRule.scopeTarget);
    // The form model still derives scope from the selected rule.
    scope.value = 'An altered DOM value';
    const [statement, rationale] = form.querySelectorAll('textarea');
    statement!.value = change.statement;
    rationale!.value = change.rationale;
    click('Create Draft');
    expect(flow.draft()?.change.scope).toBe(baseRule.scopeTarget);
    click('Analyze Impact');
    expect(
      flow
        .draft()
        ?.impact?.verification.filter(({ candidate }) => candidate.classification === 'direct')
        .map(({ candidate }) => candidate.element.identifier)
        .sort(),
    ).toEqual(['TEST-005', 'TEST-006']);
    expect(models.model()).toBe(base);
    click('Approve Developer Intent');
    await vi.waitFor(() => expect(flow.draft()?.request, flow.error()).toBeDefined());
    expect(flow.draft()?.request?.evolution?.decision.scopeTarget).toBe(baseRule.scopeTarget);
    expect(flow.draft()?.request?.artifact.data['approvalHistory']).toEqual(
      expect.arrayContaining(
        ['Edited', 'Approved'].map((event) =>
          expect.objectContaining({
            event,
            snapshot: expect.objectContaining({ scopeTarget: baseRule.scopeTarget }),
          }),
        ),
      ),
    );
    fixture.detectChanges();
    click('Prepare Reconciled Candidate');
    await vi.waitFor(() => expect(flow.draft()?.review, flow.error()).toBeDefined());
    fixture.detectChanges();
    expect(models.model()).toBe(base);
    const groups = [...root.querySelectorAll('.verification-group')];
    expect(groups.map((group) => group.querySelector('h4')?.textContent?.trim())).toEqual([
      'Directly related – Review required',
      'Indirectly related – Review candidates',
      'Other existing verification scenarios',
    ]);
    const scenarioIds = (group: Element) =>
      [...group.querySelectorAll('article')].map((item) => item.getAttribute('aria-label'));
    expect(scenarioIds(groups[0]!)).toEqual(['TEST-005', 'TEST-006']);
    expect(scenarioIds(groups[1]!)).toContain('TEST-002');
    expect(scenarioIds(groups[2]!)).toContain('TEST-004');
    const test005 = root.querySelector('article[aria-label="TEST-005"]')!;
    expect(test005.textContent).toContain(
      JSON.parse(reconciled).functionalVerificationModel.scenarios[4].scenario,
    );
    expect(test005.textContent).toMatch(/Historical governing decision\s*DI-001 · revision 13/);
    expect(test005.textContent).toContain('Proposed Not Executed');
    const verification = test005.querySelector('select')!;
    const note = test005.querySelector('textarea')!;
    expect(verification.value).toBe('Not reviewed');
    expect(note.value).toBe('');
    note.value = 'Recheck the persistence boundary.';
    note.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    verification.value = 'Needs correction';
    verification.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const select = root.querySelector<HTMLSelectElement>('label select')!;
    select.value = 'Accepted';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click('Accept Candidate Review');
    await vi.waitFor(() => expect(flow.draft()?.accepted, flow.error()).toBeDefined());
    fixture.detectChanges();
    const adopt = [...root.querySelectorAll('button')].find(
      (item) => item.textContent.trim() === 'Adopt as Working Revision',
    );
    expect(adopt?.disabled).toBe(true);
    const [acknowledgment, authorization] =
      root.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    acknowledgment!.click();
    fixture.detectChanges();
    authorization!.click();
    fixture.detectChanges();
    click('Adopt as Working Revision');
    expect(models.activeId()).toBe(3);
    expect(models.session().history.map(({ id, parent }) => [id, parent])).toEqual([
      [1, null],
      [2, 1],
      [3, 2],
    ]);
    expect(models.original()?.text).toBe(original);
    expect(models.session().history[1]?.model.text).toBe(reconciled);
    const result = JSON.parse(models.model()!.text);
    const before = JSON.parse(reconciled);
    expect(result.businessRules[1].statement).toBe(change.statement);
    expect(result.businessRules[1].governingDecision).toEqual({
      decisionId: 'DI-003',
      revision: 3,
    });
    expect(result.developerIntent.decisions.slice(0, -1)).toEqual(before.developerIntent.decisions);
    expect(result.developerIntent.decisions.at(-1)).toMatchObject({
      relatedDecisionIds: ['DI-001'],
      status: 'Approved',
      scopeTarget: baseRule.scopeTarget,
    });
    expect(result.developerIntent.scopeChangeProposals).toEqual(
      before.developerIntent.scopeChangeProposals,
    );
    expect(result.functionalVerificationModel).toEqual(before.functionalVerificationModel);
    expect(result.businessRules[0]).toEqual(before.businessRules[0]);
    expect(result.businessRules[2]).toEqual(before.businessRules[2]);
    expect(semantic.index()?.summary).toMatchObject({ elements: 41, unresolved: 0, ambiguous: 0 });
    expect(models.activeAdoption()?.reconciliation.evolution?.base).toMatchObject({
      revisionId: 2,
      reviewSha256: sha(parentReview),
      modelSha256: sha(reconciled),
    });
    const downloaded = await save();
    expect(
      await flow.projects.open(new File([downloaded.blob], downloaded.filename), confirm),
    ).toBe(true);
    expect(models.activeId()).toBe(3);
    expect(models.activeAdoption()?.review.data['functionalVerification']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'TEST-005',
          status: 'Needs correction',
          note: 'Recheck the persistence boundary.',
          governing: { decisionId: 'DI-001', revision: 13 },
          executionEstablished: false,
        }),
      ]),
    );
    const restoredWorkspace = TestBed.createComponent(ProjectWorkspace);
    restoredWorkspace.detectChanges();
    expect(restoredWorkspace.nativeElement.textContent).toContain(
      'Recheck the persistence boundary.',
    );
  });

  it('accepts a legacy unscoped successor and preserves its exact historical project artifacts', async () => {
    await prepare();
    const draft = flow.draft()!;
    const scoped = draft.request!;
    const { requestId: _requestId, ...manifest } = JSON.parse(scoped.artifact.text);
    for (const event of manifest.approvalHistory) event.snapshot.scopeTarget = '';
    const requestId = await reconciliationRequestId(sha(JSON.stringify(manifest)), {
      additionalInstructions: deterministicProvider,
    });
    const requestBytes = JSON.stringify({ ...manifest, requestId }, null, 2) + '\n';
    const request = await importReviewReconciliationRequest(
      new Blob([requestBytes]),
      scoped.artifact.filename,
      draft.base,
    );
    expect(request.evolution?.decision.scopeTarget).toBe('');
    const responseText = deterministicEvolutionText(request);
    const response = await importReviewReconciliationResponse(
      new Blob([responseText]),
      draft.review!.response.artifact.filename,
    );
    const review = await reconciliationReviewExport(
      request,
      response,
      analyzeReconciliation(request, response),
      { [request.evolution!.decision.id]: { status: 'Accepted', note: '' } },
      {},
      request.evolution!.reviewNotes,
    );
    const input = await importAdoptionReview(
      review.review.blob,
      review.review.filename,
      {
        request: request.artifact,
        response: response.artifact,
      },
      draft.base,
    );
    const models = flow.projects.models;
    const proposal = await prepareAdoptionProposal(input, models.adoptionBase());
    expect(
      models.adoptReviewedCandidate(
        {
          proposal,
          outstandingIssuesAcknowledged: true,
          replacementAuthorized: true,
          adoptionAuthorized: true,
        },
        draft.base.projectId,
      ),
    ).not.toBeNull();
    const result = await save();
    const restored = await readProjectPackage(result.blob);
    const record = restored.model.history[2]!.adoption!;
    expect(sha(await record.originalRequest.blob.text())).toBe(sha(requestBytes));
    expect(sha(await record.originalResponse.blob.text())).toBe(sha(responseText));
    expect(await record.review.blob.text()).toBe(await review.review.blob.text());
    expect(record.reconciliation.evolution?.decision.scopeTarget).toBe('');
    expect(restored.model.active).toBe(3);
  });

  it('restores project history, exact adoption artifacts and Undo and Redo for subsequent cycles', async () => {
    await prepare();
    await accept();
    expect(flow.adopt()).toBe(false);
    flow.acknowledge(true);
    flow.authorize(true);
    expect(flow.adopt()).toBe(true);
    const models = flow.projects.models;
    const text = models.model()!.text;
    const active = models.activeAdoption()!;
    const pending = active.reconciliation.evolution!;
    const saved = await save();
    expect(await flow.projects.open(new File([saved.blob], saved.filename), confirm)).toBe(true);
    expect(models.model()?.text).toBe(text);
    expect(models.activeAdoption()).toMatchObject({
      id: active.id,
      reviewPackageId: active.reviewPackageId,
    });
    expect(models.activeAdoption()?.originalRequest.sha256).toBe(active.originalRequest.sha256);
    expect(models.activeAdoption()?.originalResponse.sha256).toBe(active.originalResponse.sha256);
    expect(models.activeAdoption()?.reconciliation.evolution?.history).toEqual(pending.history);
    expect(flow.authorized()).toBe(false);
    expect(models.undo()).toBe(true);
    expect(models.model()?.text).toBe(reconciled);
    expect(models.activeAdoption()?.review.sha256).toBe(sha(parentReview));
    expect(models.redo()).toBe(true);
    expect(models.model()?.text).toBe(text);
    expect(models.history()).toHaveLength(3);
    expect(
      flow.start({
        ...change,
        statement: change.statement + '\nThe restriction remains scoped to Remember Login.',
      }),
    ).toBe(true);
    expect(flow.analyze()).toBe(true);
    expect(await flow.approveIntent(), flow.error()).toBe(true);
    expect(await flow.reconcile(), flow.error()).toBe(true);
    await accept();
    flow.acknowledge(true);
    flow.authorize(true);
    expect(flow.adopt()).toBe(true);
    expect(models.activeAdoption()?.reconciliation.evolution?.previousGovernor).toEqual({
      decisionId: 'DI-003',
      revision: 3,
    });
    const next = await save();
    expect((await readProjectPackage(next.blob)).model.active).toBe(4);
  });

  it('preserves questions, source evidence tracking and verification assessments as review only', async () => {
    await prepare();
    const draft = flow.draft()!;
    const review = draft.review!;
    expect(review.response.questions).toHaveLength(7);
    expect(review.response.evidenceRequests).toEqual(
      draft.base.adoption.originalResponse.data['additionalEvidenceRequests'],
    );
    const tracking = draft.request!.intent.context.evidenceRequests;
    expect(tracking).toEqual(draft.base.adoption.reconciliation.intent.context.evidenceRequests);
    expect(tracking.filter(({ status }) => status === 'Open')).toHaveLength(6);
    expect(tracking.filter(({ status }) => status === 'Deferred')).toHaveLength(1);
    const test = review.analysis.scenarios.find(({ id }) => id === 'TEST-005')!;
    expect(test.kind).toBe('Unchanged');
    flow.assessVerification(test.reviewKey, 'Needs correction');
    await accept();
    const accepted = flow.draft()!.accepted!.input.artifact.data;
    expect(accepted['unresolvedIssues']).toEqual(
      draft.base.adoption.review.data['unresolvedIssues'],
    );
    const assessed = accepted['functionalVerification'];
    expect(assessed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'TEST-005',
          status: 'Needs correction',
          executionEstablished: false,
        }),
      ]),
    );
    expect(review.response.candidate.model.text).toContain('proposedNotExecuted');
    expect(review.analysis.uncovered).toEqual([]);
    expect(review.analysis.traceChanges.flat()).toHaveLength(
      review.analysis.comparison.changes.length,
    );
  });

  it('rejects unsupported scope and source facts and leaves cancellation without a new revision', async () => {
    const models = flow.projects.models;
    const before = models.session();
    expect(flow.start({ ...change, scope: 'Extended session management' })).toBe(true);
    expect(flow.analyze()).toBe(true);
    expect(await flow.approveIntent()).toBe(false);
    expect(flow.error()).toMatch(/exact existing rule scope/);
    flow.cancel();
    expect(flow.start({ ...change, ruleId: 'BR-001' })).toBe(true);
    expect(flow.analyze()).toBe(true);
    expect(await flow.approveIntent()).toBe(false);
    expect(flow.error()).toMatch(/source facts are protected/i);
    flow.cancel();
    expect(flow.draft()).toBeNull();
    await prepare();
    flow.assessDecision('Rejected');
    expect(await flow.acceptReview()).toBe(false);
    expect(flow.adopt()).toBe(false);
    flow.cancel();
    expect(models.session()).toBe(before);
  });

  it('rejects stale approvals even if Undo and Redo return to the same working revision', async () => {
    await prepare();
    await accept();
    const models = flow.projects.models;
    flow.acknowledge(true);
    flow.authorize(true);
    expect(models.undo()).toBe(true);
    expect(flow.stale()).toBe(true);
    expect(models.redo()).toBe(true);
    expect(flow.stale()).toBe(true);
    expect(flow.adopt()).toBe(false);
    expect(models.history()).toHaveLength(2);
    expect(models.model()?.text).toBe(reconciled);
  });

  it('rejects a request for a different project and an altered response even with plausible review metadata', async () => {
    await prepare();
    const draft = flow.draft()!;
    const request = draft.request!;
    await expect(
      importReviewReconciliationRequest(request.artifact.blob, request.artifact.filename, {
        ...draft.base,
        projectId: 'PRJ-unrelated',
      }),
    ).rejects.toThrow(/does not match the exact adopted base/i);
    const responseText = draft.review!.response.artifact.text.replace(
      'Applied the explicitly approved',
      'Substituted the explicitly approved',
    );
    const response = await importReviewReconciliationResponse(
      new Blob([responseText]),
      draft.review!.response.artifact.filename,
    );
    const exported = await reconciliationReviewExport(
      request,
      response,
      analyzeReconciliation(request, response),
      { 'DI-003': { status: 'Accepted', note: '' } },
      {},
      {},
    );
    await expect(
      importAdoptionReview(
        exported.review.blob,
        exported.review.filename,
        {
          request: request.artifact,
          response: response.artifact,
        },
        draft.base,
      ),
    ).rejects.toThrow(/differs from the deterministic result/);
    expect(flow.projects.models.activeId()).toBe(2);
  });

  it('refuses to install a reviewed evolution in a different project at the Model Store boundary', async () => {
    await prepare();
    await accept();
    const models = flow.projects.models;
    const input = flow.draft()!.accepted!.input;
    const proposal = await prepareAdoptionProposal(input, models.adoptionBase());
    expect(
      models.adoptReviewedCandidate(
        {
          proposal,
          outstandingIssuesAcknowledged: true,
          replacementAuthorized: true,
          adoptionAuthorized: true,
        },
        'another-project',
      ),
    ).toBeNull();
    expect(models.activeId()).toBe(2);
    expect(models.history()).toHaveLength(2);
  });
});
