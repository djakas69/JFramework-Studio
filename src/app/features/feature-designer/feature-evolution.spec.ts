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
import {
  investigation,
  type BusinessRequest,
  type PlanItem,
} from '../../core/planning/change-plan';
import { PlanningStore } from '../../core/planning/planning-store';
import { readProjectPackage, type ProjectDownload } from '../../core/project/project-package';
import { ProjectWorkspace } from '../projects/project-workspace';
import { WorkflowDesigner } from '../workflow-designer/workflow-designer';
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

  function linkedDraft() {
    const planning = TestBed.inject(PlanningStore);
    const item: PlanItem = {
      ...investigation(),
      id: 'ITEM-' + crypto.randomUUID(),
      solution: 'Known solution',
      operation: 'Modify existing business rule',
      target: { id: change.ruleId, category: 'Business rule' },
      proposal: change.statement,
      rationale: change.rationale,
      status: 'Proposed',
      dependencies: [],
      result: null,
    };
    const timestamp = new Date().toISOString();
    const request: BusinessRequest = {
      ...investigation(),
      id: 'BRQ-' + crypto.randomUUID(),
      title: 'Clarify credential storage',
      description: 'Specify the accepted persistence boundary.',
      rationale: change.rationale,
      features: [planning.feature()!.id],
      status: 'In semantic design',
      created: timestamp,
      modified: timestamp,
      plan: {
        ...planning.binding(),
        id: 'PLAN-' + crypto.randomUUID(),
        objective: '',
        questions: '',
        decisions: '',
        researchNeeds: '',
        selected: [],
        items: [item],
      },
    };
    expect(planning.save(request)).toBe(true);
    const recorded = planning.requests()[0]!;
    const ticket = planning.capture({
      handoff: 'draft',
      request: request.id,
      plan: request.plan!.id,
      item: item.id,
      revision: planning.models.revision(),
      modified: recorded.modified,
      project: planning.projects.project()!.metadata.id,
    })!;
    return { planning, recorded, ticket, item };
  }

  it('links a plan item and approved decision only after reviewed adoption and verifies the link on restore', async () => {
    const { planning, ticket, item } = linkedDraft();
    const base = planning.models.session();
    expect(flow.start(change, ticket), flow.error()).toBe(true);
    expect(flow.analyze()).toBe(true);
    expect(await flow.approveIntent(), flow.error()).toBe(true);
    expect(await flow.reconcile(), flow.error()).toBe(true);
    await accept();
    expect(flow.adopt()).toBe(false);
    expect(planning.requests()[0]!.plan!.items[0]!.result).toBeNull();
    expect(planning.models.session()).toBe(base);
    flow.acknowledge(true);
    flow.authorize(true);
    expect(flow.adopt(), flow.error()).toBe(true);
    expect(planning.stale(planning.requests()[0]!.plan!)).toBe(true);
    const accepted = planning.models.activeAdoption()!;
    expect(accepted.reconciliation.evolution?.planning).toEqual(ticket.origin);
    expect(planning.requests()[0]!.plan!.items[0]!.result).toEqual({
      revision: 3,
      adoption: accepted.id,
    });
    expect(planning.resolve(ticket)).toBeNull();
    const download = await save();
    const restored = await readProjectPackage(download.blob);
    expect(restored.planning!.requests[0]!.plan!.items[0]!.id).toBe(item.id);
    expect(restored.model.history.at(-1)?.adoption?.reconciliation.evolution?.decision.id).toBe(
      'DI-003',
    );
    const forged = JSON.parse(await download.blob.text());
    forged.planning.requests[0].plan.items[0].result.revision = 2;
    await expect(readProjectPackage(new Blob([JSON.stringify(forged)]))).rejects.toThrow(
      /planning/i,
    );
  });

  it('revokes handoffs on analysis edits, revision changes and Undo followed by Redo', async () => {
    const { planning, ticket, recorded } = linkedDraft();
    expect(planning.resolve(ticket)).toBeTruthy();
    expect(flow.start(change, ticket)).toBe(true);
    expect(flow.analyze()).toBe(true);
    planning.save({ ...recorded, title: 'Revisit storage' });
    expect(flow.stale()).toBe(true);
    expect(await flow.approveIntent()).toBe(false);
    expect(planning.resolve(ticket)).toBeNull();
    const fresh = { ...ticket, modified: planning.requests()[0]!.modified };
    expect(planning.resolve(fresh)).toBeTruthy();
    expect(planning.models.undo()).toBe(true);
    expect(planning.stale(recorded.plan!)).toBe(true);
    expect(planning.models.redo()).toBe(true);
    expect(planning.resolve(fresh)).toBeNull();
    expect(planning.stale(recorded.plan!)).toBe(true);
    expect(planning.models.history()).toHaveLength(2);
    const snapshot = await save();
    const reopened = await readProjectPackage(snapshot.blob);
    expect(reopened.planning?.requests[0]?.plan?.requiresReview).toBe(true);
    expect(reopened.model.active).toBe(2);
  });

  it('keeps the canvas, selection and draft intact across display modes and panel toggles', async () => {
    const models = flow.projects.models;
    const before = models.session();
    const epoch = models.revision();
    const fixture = TestBed.createComponent(WorkflowDesigner);
    const pane = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const click = (name: string) => {
      const button = [...pane.querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === name,
      );
      expect(button, name).toBeDefined();
      button!.click();
      fixture.detectChanges();
    };
    click('New Target Workflow');
    const name = pane.querySelector<HTMLInputElement>('#workflow-inspector input')!;
    name.value = 'Draft name';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Add Start');
    click('Add End');
    const [from, to] = pane.querySelectorAll<HTMLSelectElement>('.connection select');
    from!.selectedIndex = 1;
    to!.selectedIndex = 2;
    click('Connect');
    const canvas = pane.querySelector('studio-workflow-diagram');
    const workspace = pane.querySelector<HTMLElement>('.workspace')!;
    const inspector = pane.querySelector<HTMLElement>('#workflow-inspector')!;
    Object.defineProperty(workspace, 'requestFullscreen', {
      value: vi.fn().mockRejectedValue(new Error('Fullscreen unavailable')),
    });

    click('Expand Canvas');
    expect(workspace.classList.contains('expanded')).toBe(true);
    expect(inspector.hidden).toBe(false);
    click('Hide Inspector');
    expect(inspector.hidden).toBe(true);
    click('Show Inspector');
    click('Show Workflows');
    expect(pane.querySelector<HTMLElement>('#workflow-library')!.hidden).toBe(false);
    click('Full Screen');
    await fixture.whenStable();
    expect(workspace.classList.contains('fullscreen')).toBe(true);
    expect(inspector.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(workspace.classList.contains('fullscreen')).toBe(false);
    click('Expand Canvas');
    click('Return to Normal View');

    expect(pane.querySelector('studio-workflow-diagram')).toBe(canvas);
    expect(pane.querySelector('.selection')?.textContent).toContain('Start → End');
    expect(pane.querySelector('.element-list [aria-pressed="true"]')?.textContent).toContain(
      'Start → End',
    );
    expect(name.value).toBe('Draft name');
    expect(models.session()).toBe(before);
    expect(models.revision()).toBe(epoch);
  });

  it('renders legacy behaviour and uses the workflow designer to append, review, adopt and restore R4', async () => {
    await prepare();
    const earlierScenario = flow
      .draft()!
      .review!.analysis.scenarios.find(({ id }) => id === 'TEST-005')!;
    flow.assessVerification(earlierScenario.reviewKey, 'Needs correction');
    flow.noteVerification(earlierScenario.reviewKey, 'Keep the historical verification note.');
    await accept();
    flow.acknowledge(true);
    flow.authorize(true);
    expect(flow.adopt()).toBe(true);
    const history = flow.projects.models.session().history.map(({ model }) => model.text);
    const priorPackage = await save();
    expect(
      await flow.projects.open(new File([priorPackage.blob], priorPackage.filename), confirm),
    ).toBe(true);

    const fixture = TestBed.createComponent(WorkflowDesigner);
    const pane = fixture.nativeElement as HTMLElement;
    const designer = fixture.debugElement.injector.get(FeatureEvolutionStore);
    const click = async (label: string) => {
      const el = Array.from(pane.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === label,
      );
      expect(el, label).toBeDefined();
      expect(el!.disabled, label).toBe(false);
      el!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      await vi.waitFor(() => expect(designer.busy(), designer.error()).toBe(false));
      fixture.detectChanges();
    };
    const control = <T extends HTMLElement>(label: string, type: string): T => {
      const match = Array.from(pane.querySelectorAll('label')).find((item) =>
        item.textContent?.trim().startsWith(label),
      );
      const field = match?.querySelector<T>(type);
      expect(field, label).toBeDefined();
      return field!;
    };
    const field = (label: string, value: string, type = 'input') => {
      const el = control<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(label, type);
      el.value = value;
      el.dispatchEvent(new Event(type === 'select' ? 'change' : 'input', { bubbles: true }));
      fixture.detectChanges();
    };
    const check = (label: string) => {
      control<HTMLInputElement>(label, 'input').click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    expect(pane.textContent).toContain('Legacy login command flow');
    expect(pane.textContent).toContain('Declared activity sequence');
    expect(pane.textContent).toContain('No explicit transitions declared');
    await click('Exception handling');
    expect(pane.textContent).toContain('234701');
    expect(pane.textContent).toContain('["exceptionHandling"]["evidence"]');
    expect(pane.textContent).toContain('connection_login_button_error');
    expect(flow.projects.models.model()!.text).toBe(history[2]);

    await click('New Target Workflow');
    field('Workflow name', 'Remember Login');
    field('Description', 'Never persist the password or authentication token.', 'textarea');
    field('Rationale', 'Make the target branches explicit.', 'textarea');
    check('BR-002');
    expect(pane.textContent).toContain('DI-003 · revision 3');
    expect(pane.textContent).toContain('TEST-005 · Direct');
    expect(pane.textContent).toContain('TEST-006 · Direct');
    expect(pane.textContent).toContain('TEST-002 · Indirect');
    await click('Add Start');
    await click('Add Activity');
    field('Element name', 'Read Remember Login choice');
    await click('Add Decision');
    field('Element name', 'Remember Login enabled?');
    await click('Add Activity');
    field('Element name', 'Persist username only');
    await click('Add Activity');
    field('Element name', 'Remove previously stored username');
    await click('Add End');
    await click('Validate Structure');
    expect(pane.querySelector('[role="alert"]')?.textContent).toContain('branch conditions');
    const connect = async (from: string, to: string, condition = '') => {
      const choose = (label: string, value: string) => {
        const select = control<HTMLSelectElement>(label, 'select');
        select.value = Array.from(select.options).find((option) => option.text === value)!.value;
      };
      choose('From', from);
      choose('To', to);
      field('Branch condition', condition);
      await click('Connect');
    };
    await connect('Start', 'Read Remember Login choice');
    await connect('Read Remember Login choice', 'Remember Login enabled?');
    await connect('Remember Login enabled?', 'Persist username only', 'Yes');
    await connect('Remember Login enabled?', 'Remove previously stored username', 'No');
    await connect('Persist username only', 'End');
    await connect('Remove previously stored username', 'End');
    await click('Validate Structure');
    expect(pane.textContent).toContain('Structural validation passed');
    await click('Analyze Impact');
    await click('Approve Developer Intent');
    expect(designer.error()).toBe('');
    await click('Prepare Reconciled Candidate');
    expect(designer.error()).toBe('');
    expect(
      designer.draft()!.review!.analysis.findings.filter(({ severity }) => severity === 'error'),
    ).toEqual([]);
    expect(pane.textContent).toContain('2 of 2 model changes traced');
    expect(control<HTMLSelectElement>('TEST-005 assessment', 'select').value).toBe(
      'Needs correction',
    );
    expect(control<HTMLTextAreaElement>('TEST-005 note', 'textarea').value).toBe(
      'Keep the historical verification note.',
    );
    expect(flow.projects.models.model()!.text).toBe(history[2]);
    field('Operative decision assessment', 'Accepted', 'select');
    await click('Accept Candidate Review');
    expect(designer.error()).toBe('');
    expect(
      Array.from(pane.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Adopt as Working Revision',
      )?.disabled,
    ).toBe(true);
    check('Acknowledge outstanding');
    check('Authorize replacement');
    await click('Adopt as Working Revision');
    expect(pane.textContent).toContain('Adopted working revision R4');
    const adopted = flow.projects.models.activeAdoption()!;
    const target = JSON.parse(flow.projects.models.model()!.text).behaviourModel.workflows.at(-1);
    expect(target.governingDecision).toEqual({ decisionId: 'DI-004', revision: 3 });
    expect(target.businessRuleIds).toEqual(['BR-002']);
    expect(target.nodes).toHaveLength(6);
    expect(target.transitions).toHaveLength(6);
    expect(JSON.parse(flow.projects.models.model()!.text).businessRules).toEqual(
      JSON.parse(history[2]!).businessRules,
    );
    expect(adopted.review.data['functionalVerification']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'TEST-005',
          note: 'Keep the historical verification note.',
          executionEstablished: false,
        }),
      ]),
    );
    const result = await save();
    expect(await flow.projects.open(new File([result.blob], result.filename), confirm)).toBe(true);
    expect(
      flow.projects.models
        .session()
        .history.slice(0, 3)
        .map(({ model }) => model.text),
    ).toEqual(history);
    expect(flow.projects.models.activeAdoption()!.id).toBe(adopted.id);
    expect(flow.projects.models.undo()).toBe(true);
    expect(flow.projects.models.model()!.text).toBe(history[2]);
    expect(flow.projects.models.redo()).toBe(true);
    expect(flow.projects.models.activeAdoption()!.id).toBe(adopted.id);
    expect(semantic.index()!.elements.some(({ identifier }) => identifier === target.id)).toBe(
      true,
    );
  });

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
    expect(flow.draft()?.change).toMatchObject({ scope: baseRule.scopeTarget });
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
