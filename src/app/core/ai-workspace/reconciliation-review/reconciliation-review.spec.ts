import { createHash, webcrypto } from 'node:crypto';
import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeReconciliation } from './review-analysis';
import { importReviewReconciliationRequest } from './review-request';
import { importReviewReconciliationResponse } from './review-response';
import { ReconciliationReviewStore } from './reconciliation-review-store';
import { compareModelStructure } from './model-comparison';
import { inspectAnalysis } from '../../analysis/analysis-import';
import { DeveloperIntentStore } from '../../developer-intent/developer-intent-store';
import { artifactIdentity } from '../../evidence-package/evidence-selection';
import { emptyScope } from '../../evidence-package/feature-scope';
import { buildEvidencePackage } from '../../evidence-package/package-export';
import { inspectModel } from '../../model/model-import';
import { ModelStore } from '../../model/model-store';
import { CandidateReviewStore } from '../candidate-review/candidate-review-store';
import { importEvidencePackage } from '../evidence-package-input';
import { buildGenerationRequest, generationTask } from '../model-generation-request';
import { ReconciliationStore } from '../reconciliation/reconciliation-store';
import { ReconciliationReview } from '../../../features/ai-workspace/reconciliation-review/reconciliation-review';
import { reviewLimitations } from './review-export';
import { AdoptionStore } from '../adoption/adoption-store';
import { importAdoptionReview } from '../adoption/adoption-input';
import { AdoptionWorkspace } from '../../../features/ai-workspace/adoption/adoption-workspace';

const reportText = 'first\r\n\tsecond\nthird';
const featureScope = {
  ...emptyScope,
  identifier: 'sample',
  name: 'Example feature',
  objective: 'Design target behavior',
};
const file = (name: string, value: unknown) => new File([JSON.stringify(value)], name);
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

function model(value: unknown) {
  const built = inspectModel(
    { name: 'model.json', size: 0, lastModified: 0 },
    JSON.stringify(value),
  );
  if ('issues' in built) throw new Error('Test model is invalid');
  return built.model;
}

async function pair(approveSecond = false) {
  const reportBlob = new Blob([reportText]);
  const report = await inspectAnalysis(
    { name: 'report.txt', size: reportBlob.size, lastModified: 0 },
    await reportBlob.arrayBuffer(),
  );
  const baseline = artifactIdentity(report);
  const evidence = {
    evidenceId: 'E-001',
    baselineSha256: baseline.sha256,
    startLine: 1,
    endLine: 2,
  };
  const packaged = buildEvidencePackage(
    featureScope,
    [
      {
        id: 'E-001',
        label: 'Selected lines',
        reason: 'Observe behavior',
        locator: { filename: baseline.filename, sha256: baseline.sha256, startLine: 1, endLine: 2 },
      },
    ],
    baseline,
    report,
  )!;
  const source = await importEvidencePackage(packaged.blob, packaged.filename);
  if (!('snapshot' in source)) throw new Error(source.error);
  const generation = await buildGenerationRequest(source.snapshot, {
    taskType: generationTask.type,
    additionalInstructions: '',
  });
  const originalCandidate = {
    metadata: {
      status: 'candidate',
      baseline: { id: 'base', filename: baseline.filename, sha256: baseline.sha256 },
    },
    featureScope: { ...featureScope },
    useCaseModel: [
      { id: 'UC-01', name: 'Observed behavior', classification: 'observedSourceFact' },
    ],
    traceability: {
      claimLinks: [{ modelLocation: '/useCaseModel/0', evidenceTraceabilityIndex: 0 }],
    },
    functionalVerificationModel: {
      scenarios: [
        {
          id: 'TEST-001',
          scenario: 'Original proposal',
          status: 'proposedNotExecuted',
          basis: 'UC-01',
        },
      ],
    },
  };
  const generationResponse = {
    responseType: 'jframework-model-generation-response',
    formatVersion: '0.1',
    requestId: generation.requestId,
    candidateModel: originalCandidate,
    evidenceTraceability: [{ ...evidence, modelLocation: '/useCaseModel/0' }],
    interpretationsAndUncertainties: ['Behavior may differ elsewhere.'],
    openQuestions: ['What remains unknown?'],
    additionalEvidenceRequests: [
      { missingInformation: 'More report lines', reason: 'Review additional context.' },
    ],
    knownLimitations: ['Static evidence only.'],
  };
  const candidateStore = TestBed.inject(CandidateReviewStore);
  await candidateStore.importRequest(new File([generation.blob], generation.filename));
  await candidateStore.importResponse(file('generation-response.json', generationResponse));
  candidateStore.updateEvidenceRequest(0, { status: 'Deferred', note: 'Later.' });
  if (!candidateStore.setAcceptance(true)) throw new Error('Candidate fixture failed.');
  const intent = TestBed.inject(DeveloperIntentStore);
  if (!(await intent.useSession())) throw new Error('Review fixture failed.');
  const approved = intent.create({
    type: 'Change',
    questionIds: ['Q-001'],
    modelLocations: ['UC-01'],
  })!;
  intent.edit(approved.id, {
    title: 'Target decision',
    statement: 'Use chosen target behavior',
    rationale: 'Meet scope goal',
    evidenceReferences: [evidence],
    scopeTarget: 'Target rule',
  });
  if (intent.approveDecision(approved.id).length) throw new Error('Decision fixture failed.');
  const second = intent.create()!;
  if (approveSecond) {
    intent.edit(second.id, {
      title: 'Second decision',
      statement: 'Retain the existing target behavior.',
      rationale: 'No structural change is needed.',
    });
    if (intent.approveDecision(second.id).length)
      throw new Error('Second decision fixture failed.');
  }
  await intent.prepare();
  intent.approveExport(true);
  const workspace = TestBed.inject(ReconciliationStore);
  if (!(await workspace.useSession())) throw new Error('Reconciliation fixture failed.');
  await workspace.prepare();
  workspace.approve(true);
  const built = workspace.exportApproved()!;
  const governing = { decisionId: approved.id, revision: 3 };
  const affected = ['/businessRules/0', '/functionalVerificationModel/scenarios/1'];
  const response = {
    responseType: 'jframework-model-reconciliation-response',
    formatVersion: '0.1',
    requestId: built.requestId,
    reconciledCandidateModel: {
      ...originalCandidate,
      businessRules: [
        { id: 'BR-001', statement: 'Target behavior', classification: 'targetDesign' },
      ],
      functionalVerificationModel: {
        scenarios: [
          ...originalCandidate.functionalVerificationModel.scenarios,
          {
            id: 'TEST-002',
            scenario: 'Propose checking target behavior',
            status: 'proposedNotExecuted',
            basis: 'BR-001',
            governingDecision: governing,
          },
        ],
      },
    },
    decisionReconciliationResults: [
      {
        ...governing,
        outcome: 'applied',
        affectedModelLocations: affected,
        reason: 'Target rule proposed.',
      },
      ...(approveSecond
        ? [
            {
              decisionId: second.id,
              revision: 3,
              outcome: 'no-model-change',
              affectedModelLocations: [],
              reason: 'Existing behavior already represents this decision.',
            },
          ]
        : []),
    ],
    modelChangeTraceability: [
      {
        changeSummary: 'Add target rule and scenario',
        originalModelLocations: ['/useCaseModel/0'],
        affectedModelLocations: affected,
        governingDecisions: [governing],
        evidenceReferences: [evidence],
        idChanges: [],
      },
    ],
    unresolvedQuestions: [
      {
        questionId: 'Q-001',
        originalText: 'What remains unknown?',
        status: 'Open',
        note: '',
        reason: 'Additional input needed.',
      },
    ],
    unresolvedConflicts: [],
    additionalEvidenceRequests: [
      {
        originalRequestIndex: 0,
        missingInformation: 'More report lines',
        reason: 'Still needed.',
        questionIds: ['Q-001'],
      },
    ],
    knownLimitations: ['Tests were not executed.'],
  };
  return { request: new File([built.blob], built.filename), built, response };
}
type ResponseFixture = Awaited<ReturnType<typeof pair>>['response'];

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  TestBed.configureTestingModule({});
});
afterEach(() => vi.unstubAllGlobals());

describe('independent model comparison', () => {
  it('corresponds stable IDs across reorders and detects duplicate sibling IDs', () => {
    const original = model({
      records: [
        { id: 'a', value: 1 },
        { id: 'b', value: 2 },
      ],
    });
    const moved = compareModelStructure(
      original,
      model({
        records: [
          { id: 'b', value: 2 },
          { id: 'a', value: 1 },
        ],
      }),
    );
    expect(moved.changes).toEqual([]);
    expect(moved.reorderedArrays).toEqual(['/records']);
    expect(moved.records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          identifier: 'a',
          before: '/records/0',
          after: '/records/1',
          kind: 'Unchanged',
        }),
      ]),
    );
    expect(
      compareModelStructure(original, model({ records: [{ id: 'a' }, { id: 'a' }] })).duplicateIds,
    ).toEqual(['/records · a']);
  });

  it('compares anonymous arrays by position and retains escaped JSON Pointers', () => {
    const comparison = compareModelStructure(
      model({ 'a/b~c': [1, 2] }),
      model({ 'a/b~c': [2, 1, 3] }),
    );
    expect(comparison.changes.map(({ kind, before, after }) => [kind, before, after])).toEqual([
      ['Modified', '/a~1b~0c/0', '/a~1b~0c/0'],
      ['Modified', '/a~1b~0c/1', '/a~1b~0c/1'],
      ['Added', null, '/a~1b~0c/2'],
    ]);
  });
});

describe('reconciliation response and review', () => {
  it('independently associates a valid pair, calculates changes and preserves original issues and verification status', async () => {
    const { request, built, response } = await pair();
    const imported = await importReviewReconciliationRequest(request, request.name);
    const artifact = file('response.json', response);
    const reconciled = await importReviewReconciliationResponse(artifact, artifact.name);
    expect(imported.artifact.sha256).toBe(sha(built.json));
    expect(reconciled.artifact.sha256).toBe(sha(await artifact.text()));
    const review = analyzeReconciliation(imported, reconciled);
    expect(review.findings.filter((item) => item.severity === 'error')).toEqual([]);
    expect(review.comparison.changes.map((item) => item.after)).toEqual([
      '/functionalVerificationModel/scenarios/1',
      '/businessRules/0',
    ]);
    expect(review.reviewed[0]?.changes).toHaveLength(2);
    expect(review.traceChanges[0]).toHaveLength(2);
    expect(review.scenarios.map((item) => [item.id, item.kind, item.status])).toEqual([
      ['TEST-001', 'Unchanged', 'proposedNotExecuted'],
      ['TEST-002', 'Added', 'proposedNotExecuted'],
    ]);
    expect(imported.intent.context.evidenceRequests[0]).toMatchObject({
      status: 'Deferred',
      note: 'Later.',
    });
    expect(reconciled.questions[0]?.status).toBe('Open');
  });

  const corruptions: [string, (value: ResponseFixture) => void, RegExp][] = [
    [
      'wrong decision revision',
      (r) => {
        r.decisionReconciliationResults[0]!.revision = 4;
      },
      /wrong-revision decision result/,
    ],
    [
      'non-operative result',
      (r) => {
        r.decisionReconciliationResults[0]!.decisionId = 'DI-002';
      },
      /non-operative.*decision result/,
    ],
    [
      'duplicate result',
      (r) => {
        r.decisionReconciliationResults.push(r.decisionReconciliationResults[0]!);
      },
      /duplicate.*decision result/,
    ],
    [
      'invalid pointer',
      (r) => {
        r.modelChangeTraceability[0]!.originalModelLocations = ['/wrong'];
      },
      /unresolved JSON Pointer/,
    ],
    [
      'invalid evidence',
      (r) => {
        r.modelChangeTraceability[0]!.evidenceReferences[0]!.endLine = 3;
      },
      /outside the selected/,
    ],
    [
      'untraced changes',
      (r) => {
        r.modelChangeTraceability = [];
      },
      /lack traceability/,
    ],
    [
      'unfounded trace',
      (r) => {
        r.modelChangeTraceability[0]!.affectedModelLocations = ['/metadata/status'];
      },
      /no corresponding calculated/,
    ],
    [
      'changed original feature scope',
      (r) => {
        r.reconciledCandidateModel.featureScope.objective = 'Different';
      },
      /Protected original context/,
    ],
    [
      'changed source assertion',
      (r) => {
        r.reconciledCandidateModel.useCaseModel[0]!.name = 'Replaced factual declaration';
      },
      /source context changed/,
    ],
    [
      'lost original unresolved issue',
      (r) => {
        r.unresolvedQuestions = [];
      },
      /Original unresolved question.*missing/,
    ],
    [
      'invalid evidence request index',
      (r) => {
        r.additionalEvidenceRequests[0]!.originalRequestIndex = 99;
      },
      /originalRequestIndex/,
    ],
    [
      'unsupported verification execution claim',
      (r) => {
        r.reconciledCandidateModel.functionalVerificationModel.scenarios[1]!.status = 'passed';
      },
      /claims test execution/,
    ],
  ];

  it.each(corruptions)('blocks candidate acceptance for %s', async (_title, mutate, reason) => {
    const { request, response } = await pair();
    mutate(response);
    const store = TestBed.inject(ReconciliationReviewStore);
    await store.importRequest(request);
    await store.importResponse(file('invalid.json', response));
    expect(
      store
        .analysis()
        ?.findings.some((item) => item.severity === 'error' && reason.test(item.message)),
    ).toBe(true);
    expect(store.accept(true)).toBe(false);
  });

  it('blocks incompatible or mismatched envelopes and clears stale review context', async () => {
    const { request, response } = await pair();
    const store = TestBed.inject(ReconciliationReviewStore);
    await store.importRequest(request);
    await store.importResponse(file('good.json', response));
    expect(store.accept(true)).toBe(true);
    await store.prepare();
    store.approve(true);
    const replacement = store.importResponse(
      file('wrong-id.json', { ...response, requestId: 'MRR-other' }),
    );
    expect(store.prepared()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    expect(await replacement).toBe(true);
    expect(store.pair()).toBe('mismatch');
    expect(store.accept(true)).toBe(false);
    expect(
      await store.importResponse(file('wrong-version.json', { ...response, formatVersion: '0.2' })),
    ).toBe(false);
    expect(store.response()).toBeNull();
    expect(store.responseState().kind).toBe('failed');
  });

  it('does not trust an altered operative projection or request identity', async () => {
    const { built } = await pair();
    const altered = built.json.replace(
      '"decisionPointer": "/intentPackage/decisions/0"',
      '"decisionPointer": "/intentPackage/decisions/1"',
    );
    expect(altered).not.toBe(built.json);
    await expect(
      importReviewReconciliationRequest(new Blob([altered]), 'changed.json'),
    ).rejects.toThrow(/operativeIntent/);
    await expect(
      importReviewReconciliationRequest(
        new Blob([built.json.replace(/MRR-[a-f0-9]{64}/, 'MRR-other')]),
        'changed.json',
      ),
    ).rejects.toThrow(/request ID/);
  });

  it('requires an explicit identifier change when a renamed sibling preserves its other fields', async () => {
    const { request, response } = await pair();
    const imported = await importReviewReconciliationRequest(request, request.name);
    const pointer = '/functionalVerificationModel/scenarios/0';
    response.reconciledCandidateModel.functionalVerificationModel.scenarios[0]!.id = 'TEST-010';
    response.modelChangeTraceability[0]!.originalModelLocations.push(pointer);
    response.modelChangeTraceability[0]!.affectedModelLocations.push(pointer);
    const incoming = () =>
      importReviewReconciliationResponse(file('response.json', response), 'response.json');
    expect(
      analyzeReconciliation(imported, await incoming()).findings.some(
        (item) =>
          item.severity === 'error' && item.message.includes('Undocumented identifier change'),
      ),
    ).toBe(true);
    Object.assign(response.modelChangeTraceability[0]!, {
      idChanges: [
        { oldId: 'TEST-001', newId: 'TEST-010', rationale: 'Explicit candidate naming change.' },
      ],
    });
    expect(
      analyzeReconciliation(imported, await incoming()).findings.filter(
        (item) => item.severity === 'error',
      ),
    ).toEqual([]);
  });

  it('prepares exact deterministic exports after both gates and leaves imported and working artifacts intact', async () => {
    const { request, response } = await pair();
    const modelStore = TestBed.inject(ModelStore);
    await modelStore.importFile(file('working.json', { metadata: { feature: 'Working model' } }));
    const current = modelStore.model();
    const history = modelStore.history();
    const store = TestBed.inject(ReconciliationReviewStore);
    const artifact = file('response.json', response);
    expect(await store.useSession()).toBe(true);
    await store.importResponse(artifact);
    store.assess('decision', 'DI-001', {
      status: 'Accepted',
      note: 'Accepted as candidate intent.',
    });
    store.assess('verification', '/functionalVerificationModel/scenarios/1', {
      status: 'Needs correction',
    });
    store.note('Q-001', 'Still open for review.');
    expect(await store.prepare()).toBe(false);
    expect(store.accept(true)).toBe(true);
    expect(await store.prepare()).toBe(true);
    expect(store.exportApproved()).toBeNull();
    expect(store.approve(true)).toBe(true);
    const first = store.exportApproved()!;
    const parsed = JSON.parse(await first.review.blob.text());
    expect(parsed.originalRequest).toEqual(JSON.parse(await request.text()));
    expect(parsed.originalResponse).toEqual(response);
    expect(parsed.decisionReviews[0]).toMatchObject({
      status: 'Accepted',
      note: 'Accepted as candidate intent.',
    });
    expect(parsed.functionalVerification[1]).toMatchObject({
      status: 'Needs correction',
      executionEstablished: false,
    });
    expect(parsed.unresolvedIssues.reviewNotes['Q-001']).toBe('Still open for review.');
    expect(parsed.candidateAcceptance.implementationReadinessEstablished).toBe(false);
    expect(await first.candidate.blob.text()).toBe(store.response()!.candidate.model.text);
    store.accept(true);
    await store.prepare();
    store.approve(true);
    const second = store.exportApproved()!;
    expect(second.packageId).toBe(first.packageId);
    expect(await second.review.blob.text()).toBe(await first.review.blob.text());
    store.assess('decision', 'DI-001', { note: 'Updated.' });
    expect(store.accepted()).toBe(false);
    expect(store.prepared()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    expect(JSON.parse(await artifact.text())).toEqual(response);
    expect(modelStore.model()).toBe(current);
    expect(modelStore.history()).toEqual(history);
  });
});

describe('rendered reconciliation review regressions', () => {
  let fixture: ComponentFixture<ReconciliationReview>;
  let root: HTMLElement;
  let store: ReconciliationReviewStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReconciliationReview],
      providers: [provideRouter([])],
    });
  });

  async function render(override: Partial<ResponseFixture> = {}) {
    const { request, response } = await pair(true);
    const responseFile = file('response.json', { ...response, ...override });
    store = TestBed.inject(ReconciliationReviewStore);
    await store.importRequest(request);
    await store.importResponse(responseFile);
    fixture = TestBed.createComponent(ReconciliationReview);
    root = fixture.nativeElement;
    fixture.detectChanges();
    return { request, responseFile };
  }

  function button(label: string): HTMLButtonElement {
    const found = [...root.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === label,
    );
    if (!found) throw new Error('Missing button ' + label);
    return found;
  }

  function click(label: string): void {
    button(label).click();
    fixture.detectChanges();
  }

  function field<T extends HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    selector: string,
  ): T {
    const item = root.querySelector<T>(selector);
    if (!item) throw new Error('Missing field ' + selector);
    return item;
  }

  function setValue(selector: string, value: string, event: 'input' | 'change'): void {
    const input = field(selector);
    input.value = value;
    input.dispatchEvent(new Event(event, { bubbles: true }));
    fixture.detectChanges();
  }

  function chooseAddedRule(): void {
    const record = [...root.querySelectorAll<HTMLButtonElement>('.rows button')].find(
      (item) => item.textContent?.includes('Added') && item.textContent.includes('BR-001'),
    );
    if (!record) throw new Error('Missing added business rule');
    record.click();
    fixture.detectChanges();
    expect(root.querySelector('.inspector')?.textContent).toContain('Target behavior');
  }

  it.each([
    ['search', '#comparison-search', 'no matching ID', 'input', 'BR-001'],
    ['section', '.filters label:nth-child(2) select', 'useCaseModel', 'change', ''],
    ['change type', '.filters label:nth-child(3) select', 'Modified', 'change', ''],
  ] as const)(
    'clears the selected record when the %s filter excludes it',
    async (_name, selector, exclude, event, restore) => {
      await render();
      click('Model Comparison');
      setValue('#comparison-search', 'BR-001', 'input');
      chooseAddedRule();
      setValue(selector, exclude, event);
      expect(root.textContent).toContain('0 records match');
      expect(root.querySelector('.inspector')).toBeNull();
      setValue(selector, restore, event);
      expect(root.querySelector('.rows button')).not.toBeNull();
      expect(root.querySelector('.inspector')).toBeNull();
    },
  );

  it('keeps matching selections and opens explicit cross-tab inspections despite filters', async () => {
    await render();
    click('Model Comparison');
    chooseAddedRule();
    setValue('.filters label:nth-child(2) select', 'businessRules', 'change');
    expect(root.querySelector('.inspector')?.textContent).toContain('Target behavior');
    setValue('.filters label:nth-child(3) select', 'Modified', 'change');
    expect(root.querySelector('.inspector')).toBeNull();

    click('Change Traceability');
    click('Original /useCaseModel/0');
    expect(root.querySelector('.inspector')?.textContent).toContain('Observed behavior');
    expect(root.textContent).toContain('0 records match');
    click('Decision Reconciliation');
    click('Inspect /businessRules/0');
    expect(root.querySelector('.inspector')?.textContent).toContain('Target behavior');
    setValue('#comparison-search', 'different search', 'input');
    expect(root.querySelector('.inspector')).toBeNull();
  });

  async function prepareApprovedExport() {
    click('Review and Export');
    expect(button('Export Model Reconciliation Review Package').disabled).toBe(true);
    field('#candidate-acceptance').click();
    fixture.detectChanges();
    click('Prepare review package');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('#review-export-approval')).not.toBeNull();
    });
    expect(button('Export Model Reconciliation Review Package').disabled).toBe(true);
    field('#review-export-approval').click();
    fixture.detectChanges();
    expect(button('Export Model Reconciliation Review Package').disabled).toBe(false);
    return JSON.parse(await store.exportApproved()!.review.blob.text());
  }

  it('restores independent decision assessments and notes and exports what the summary displays', async () => {
    await render();
    click('Decision Reconciliation');
    setValue('#assessment-DI-001', 'Accepted', 'change');
    setValue('#note-DI-001', 'Reviewed the target change.', 'input');
    setValue('#note-DI-002', 'Needs more detail.', 'input');
    setValue('#assessment-DI-002', 'Needs correction', 'change');
    click('Overview');
    click('Decision Reconciliation');
    expect(field('#assessment-DI-001').value).toBe('Accepted');
    expect(field('#note-DI-001').value).toBe('Reviewed the target change.');
    expect(field('#assessment-DI-002').value).toBe('Needs correction');
    expect(field('#note-DI-002').value).toBe('Needs more detail.');

    const exported = await prepareApprovedExport();
    const summary = root.textContent!.replace(/\s+/g, ' ');
    expect(summary).toContain('DI-001 · applied · Accepted');
    expect(summary).toContain('DI-002 · no-model-change · Needs correction');
    expect(exported.decisionReviews).toMatchObject([
      { decisionId: 'DI-001', status: 'Accepted', note: 'Reviewed the target change.' },
      { decisionId: 'DI-002', status: 'Needs correction', note: 'Needs more detail.' },
    ]);

    click('Decision Reconciliation');
    setValue('#note-DI-001', 'Revised after export approval.', 'input');
    expect(field('#assessment-DI-001').value).toBe('Accepted');
    click('Review and Export');
    expect(field<HTMLInputElement>('#candidate-acceptance').checked).toBe(false);
    expect(root.querySelector('#review-export-approval')).toBeNull();
    expect(button('Export Model Reconciliation Review Package').disabled).toBe(true);
  });

  it('restores independent verification assessments and notes until an artifact is replaced', async () => {
    const { responseFile } = await render();
    const original = '.verification-scenario:nth-of-type(1)';
    const added = '.verification-scenario:nth-of-type(2)';
    click('Functional Verification');
    setValue(original + ' select', 'Rejected', 'change');
    setValue(original + ' textarea', 'Original scenario needs a new basis.', 'input');
    setValue(added + ' textarea', 'Proposal reviewed only.', 'input');
    setValue(added + ' select', 'Accepted', 'change');
    click('Overview');
    click('Functional Verification');
    expect(field(original + ' select').value).toBe('Rejected');
    expect(field(original + ' textarea').value).toBe('Original scenario needs a new basis.');
    expect(field(added + ' select').value).toBe('Accepted');
    expect(field(added + ' textarea').value).toBe('Proposal reviewed only.');

    const exported = await prepareApprovedExport();
    expect(root.textContent).toContain('Verification scenarios assessed · 2');
    expect(exported.functionalVerification).toMatchObject([
      {
        id: 'TEST-001',
        status: 'Rejected',
        note: 'Original scenario needs a new basis.',
        executionEstablished: false,
      },
      {
        id: 'TEST-002',
        status: 'Accepted',
        note: 'Proposal reviewed only.',
        executionEstablished: false,
      },
    ]);
    click('Input');
    const input = field<HTMLInputElement>('#reconciliation-review-response');
    Object.defineProperty(input, 'files', { configurable: true, value: [responseFile] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.textContent).toContain('Request and response associated.');
    });
    click('Functional Verification');
    expect(field(added + ' select').value).toBe('Not reviewed');
    expect(field(added + ' textarea').value).toBe('');
    click('Review and Export');
    expect(field<HTMLInputElement>('#candidate-acceptance').checked).toBe(false);
    expect(button('Export Model Reconciliation Review Package').disabled).toBe(true);
  });

  it('deduplicates both limitation lists in order and preserves imported provenance in the export', async () => {
    const originalResponse = [
      'Static evidence only.',
      'Distinct agent limitation.',
      reviewLimitations[0],
      'Static evidence only.',
    ];
    const { request, responseFile } = await render({ knownLimitations: originalResponse });
    const requestData = JSON.parse(await request.text());
    const originalRequest: string[] = requestData.intentPackage.candidateReview.knownLimitations;
    click('Unresolved Issues');
    const heading = [...root.querySelectorAll('h3')].find(
      (item) => item.textContent === 'Known limitations',
    );
    const list = (element: Element | null | undefined) =>
      [...(element?.children ?? [])].map((item) => item.textContent?.trim());
    expect(list(heading?.nextElementSibling)).toEqual([
      ...new Set([...originalRequest, ...originalResponse]),
    ]);

    const exported = await prepareApprovedExport();
    expect(list(root.querySelector('.panel > ul'))).toEqual([
      ...new Set([...reviewLimitations, ...originalResponse]),
    ]);
    expect(exported.originalRequest).toEqual(requestData);
    expect(exported.originalResponse).toEqual(JSON.parse(await responseFile.text()));
    expect(exported.originalResponse.knownLimitations).toEqual(originalResponse);
  });
});

describe('controlled model adoption', () => {
  async function acceptedReview(
    status: 'Accepted' | 'Needs correction' = 'Accepted',
    framing = '',
  ) {
    const { request, response } = await pair(true);
    const reviews = TestBed.inject(ReconciliationReviewStore);
    await reviews.importRequest(request);
    await reviews.importResponse(
      new File([framing, JSON.stringify(response)], 'reconciliation-response.json'),
    );
    reviews.assess('decision', 'DI-001', { status, note: 'First decision review.' });
    reviews.assess('decision', 'DI-002', { status: 'Accepted', note: 'Second decision review.' });
    reviews.assess('verification', '/functionalVerificationModel/scenarios/1', {
      status: 'Accepted',
    });
    expect(reviews.accept(true)).toBe(true);
    expect(await reviews.prepare()).toBe(true);
    const preview = reviews.prepared()!;
    return {
      reviews,
      preview,
      response,
      file: new File([preview.review.blob], preview.review.filename),
    };
  }

  type ChangedManifest = {
    calculatedComparison: { counts: { added: number } };
    candidateAcceptance: { modelApprovalEstablished: boolean };
    requestIdentity: { originalBytesSha256: string };
    responseIdentity: { originalBytesSha256: string; byteSize: number };
    decisionReviews: { revision: number }[];
    traceabilityReview: { traces: { changeIndexes: number[] }[] };
  };

  function amended(
    text: string,
    change: (manifest: ChangedManifest) => void,
    changeResponse?: (response: ResponseFixture) => void,
  ): File {
    const {
      packageId: _id,
      originalRequest: _request,
      originalResponse: _response,
      ...manifest
    } = JSON.parse(text);
    const root = parseTree(text)!;
    const source = (key: string) => {
      const node = findNodeAtLocation(root, [key])!;
      return text.slice(node.offset, node.offset + node.length);
    };
    let response = source('originalResponse');
    change(manifest as ChangedManifest);
    if (changeResponse) {
      const decoded = JSON.parse(response) as ResponseFixture;
      changeResponse(decoded);
      response = JSON.stringify(decoded);
      manifest.responseIdentity.originalBytesSha256 = sha(response);
      manifest.responseIdentity.byteSize = Buffer.byteLength(response);
    }
    const packageId = 'MRV-' + sha(JSON.stringify(manifest));
    const json =
      JSON.stringify({ packageId, ...manifest }, null, 2).slice(0, -2) +
      ',\n  "originalRequest": ' +
      source('originalRequest') +
      ',\n  "originalResponse": ' +
      response +
      '\n}\n';
    return new File([json], 'amended.review.json');
  }

  it('independently verifies the review and candidate while preserving assessments and original unresolved context', async () => {
    const { file, preview } = await acceptedReview();
    const untouched = await file.text();
    const input = await importAdoptionReview(file, file.name);
    expect(input.packageId).toBe(preview.packageId);
    expect(input.artifact.sha256).toBe(sha(untouched));
    expect(input.candidateSha256).toBe(sha(await preview.candidate.blob.text()));
    expect(input.candidate.text).toBe(await preview.candidate.blob.text());
    expect(input.analysis.reviewed.map(({ decision }) => [decision.id, decision.revision])).toEqual(
      [
        ['DI-001', 3],
        ['DI-002', 3],
      ],
    );
    expect(input.analysis.comparison.changes).toHaveLength(2);
    expect(input.analysis.uncovered).toEqual([]);
    expect(input.blockers).toEqual([]);
    expect(input.request.intent.context.evidenceRequests[0]).toMatchObject({ status: 'Deferred' });
    expect(input.response.questions[0]?.status).toBe('Open');
    expect(input.verificationAssessments['/functionalVerificationModel/scenarios/1']?.status).toBe(
      'Accepted',
    );
    expect(await file.text()).toBe(untouched);
    expect(TestBed.inject(ModelStore).model()).toBeNull();
  });

  it.each([
    [
      'calculated counts',
      (p: ChangedManifest) => {
        p.calculatedComparison.counts.added++;
      },
      /calculatedComparison/,
    ],
    [
      'candidate acceptance',
      (p: ChangedManifest) => {
        p.candidateAcceptance.modelApprovalEstablished = true;
      },
      /acceptance for further development/,
    ],
    [
      'request identity',
      (p: ChangedManifest) => {
        p.requestIdentity.originalBytesSha256 = 'a'.repeat(64);
      },
      /original bytes/,
    ],
    [
      'wrong approval revision',
      (p: ChangedManifest) => {
        p.decisionReviews[0]!.revision++;
      },
      /decisionReviews/,
    ],
    [
      'trace coverage declaration',
      (p: ChangedManifest) => {
        p.traceabilityReview.traces[0]!.changeIndexes = [];
      },
      /traceabilityReview/,
    ],
  ] as const)(
    'rejects altered %s even with a recomputed review ID',
    async (_title, change, reason) => {
      const { file } = await acceptedReview();
      const changed = amended(await file.text(), change);
      await expect(importAdoptionReview(changed, changed.name)).rejects.toThrow(reason);
    },
  );

  it('recalculates protected context and actual untraced changes even when the response digest is recomputed', async () => {
    const { file } = await acceptedReview();
    const text = await file.text();
    const untraced = amended(
      text,
      () => {},
      (r) => {
        Object.assign(r.reconciledCandidateModel, { unrelated: true });
      },
    );
    await expect(importAdoptionReview(untraced, untraced.name)).rejects.toThrow(
      /lack traceability/,
    );
    const protectedContext = amended(
      text,
      () => {},
      (r) => {
        r.reconciledCandidateModel.featureScope.objective = 'New objective';
      },
    );
    await expect(importAdoptionReview(protectedContext, protectedContext.name)).rejects.toThrow(
      /Protected original context/,
    );
    const broken = new File(['{ broken'], 'broken.json');
    await expect(importAdoptionReview(broken, broken.name)).rejects.toThrow(/valid JSON/);
  });

  it('blocks a decision that needs correction without upgrading its assessment', async () => {
    const { file } = await acceptedReview('Needs correction');
    const adoption = TestBed.inject(AdoptionStore);
    expect(await adoption.importFile(file)).toBe(true);
    expect(adoption.context()?.decisionAssessments['DI-001']?.status).toBe('Needs correction');
    expect(adoption.blockers()[0]).toMatch(/DI-001 revision 3.*Accepted/);
    expect(await adoption.prepare()).toBe(false);
    expect(adoption.adopt()).toBe(false);
  });

  it('uses only an exact approved session export and verifies nonstandard framing against the original session snapshots', async () => {
    const { reviews, file } = await acceptedReview('Accepted', ' \t\n');
    const adoption = TestBed.inject(AdoptionStore);
    expect(await adoption.useSession()).toBe(false);
    expect(await adoption.importFile(file)).toBe(false);
    expect(adoption.input().kind).toBe('failed');
    reviews.approve(true);
    expect(await adoption.useSession()).toBe(true);
    expect(adoption.context()?.blockers).toEqual([]);
    expect(await adoption.prepare()).toBe(true);
    expect(adoption.adopt()).toBe(false);
  });

  it('adopts an initially empty model once and exports the exact candidate and deterministic recorded provenance after separate approval', async () => {
    const { file, preview } = await acceptedReview();
    const adoption = TestBed.inject(AdoptionStore);
    const models = TestBed.inject(ModelStore);
    await adoption.importFile(file);
    expect(await adoption.prepare()).toBe(true);
    expect(models.history()).toEqual([]);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(false);
    adoption.acknowledgeIssues(true);
    adoption.authorizeAdoption(true);
    const approval = adoption.authorization()!;
    expect(adoption.adopt()).toBe(true);
    expect(adoption.adopt()).toBe(false);
    expect(models.adoptReviewedCandidate(approval)).toBeNull();
    expect(models.activeId()).toBe(1);
    expect(models.history()).toHaveLength(1);
    expect(models.activeAdoption()?.previous).toBeNull();
    expect(models.model()?.text).toBe(await preview.candidate.blob.text());
    expect(JSON.parse(models.model()!.text).metadata.status).toBe('candidate');

    expect(adoption.prepareExport()).toBe(true);
    expect(adoption.approvedDownloads()).toBeNull();
    adoption.approveExport(true);
    const first = adoption.approvedDownloads()!;
    expect(await first.model.blob.text()).toBe(await preview.candidate.blob.text());
    const exported = JSON.parse(await first.package.blob.text());
    expect(exported.originalReviewPackage).toEqual(JSON.parse(await file.text()));
    expect(exported.authorization).toEqual({
      outstandingIssuesAcknowledged: true,
      adoptionAuthorized: true,
      replacementAuthorized: false,
    });
    expect(exported.lifecycle).toMatchObject({
      modelApprovalEstablished: false,
      functionalVerificationExecutionEstablished: false,
    });
    adoption.close();
    expect(adoption.prepareExport()).toBe(true);
    adoption.approveExport(true);
    expect(await adoption.approvedDownloads()!.package.blob.text()).toBe(
      await first.package.blob.text(),
    );
  });

  it('requires replacement authorization and preserves revision-bound adoption provenance across undo and redo', async () => {
    const { file } = await acceptedReview();
    const adoption = TestBed.inject(AdoptionStore);
    const models = TestBed.inject(ModelStore);
    await models.importFile(
      new File(['{"metadata":{"featureIdentifier":"sample"},"prior":true}'], 'prior.json'),
    );
    const prior = models.model();
    const previousHistory = models.history();
    await adoption.importFile(file);
    expect(await adoption.prepare()).toBe(true);
    expect(adoption.proposal()?.comparison?.changes.length).toBeGreaterThan(0);
    expect(models.model()).toBe(prior);
    expect(models.history()).toEqual(previousHistory);
    adoption.acknowledgeIssues(true);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(false);
    adoption.authorizeReplacement(true);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(true);
    const record = models.activeAdoption()!;
    expect(record.previous?.revisionId).toBe(1);
    expect(record.resulting.revisionId).toBe(2);
    expect(models.history()[1]?.parent).toBe(1);
    adoption.prepareExport();
    adoption.approveExport(true);
    expect(models.undo()).toBe(true);
    expect(models.model()).toBe(prior);
    expect(models.activeAdoption()).toBeNull();
    expect(adoption.approvedDownloads()).toBeNull();
    expect(models.redo()).toBe(true);
    expect(models.activeAdoption()).toBe(record);
    expect(adoption.approvedDownloads()).toBeNull();
  });

  it('blocks unrelated work and revokes authorization after an active model change or even a same-file input replacement', async () => {
    const { file } = await acceptedReview();
    const adoption = TestBed.inject(AdoptionStore);
    const models = TestBed.inject(ModelStore);
    await models.importFile(new File(['{"metadata":{"featureIdentifier":"other"}}'], 'other.json'));
    await adoption.importFile(file);
    expect(adoption.blockers()[0]).toMatch(/unrelated or unverified/);
    expect(await adoption.prepare()).toBe(false);
    expect(models.history()).toHaveLength(1);
    expect(models.activeAdoption()).toBeNull();

    await models.importFile(new File(['{"metadata":{"featureIdentifier":"sample"}}'], 'same.json'));
    await adoption.prepare();
    adoption.acknowledgeIssues(true);
    adoption.authorizeReplacement(true);
    adoption.authorizeAdoption(true);
    const captured = adoption.authorization()!;
    await models.importFile(
      new File(['{"metadata":{"featureIdentifier":"sample"},"changed":true}'], 'same.json'),
    );
    expect(adoption.stale()).toBe(true);
    expect(adoption.authorization()).toBeNull();
    expect(models.adoptReviewedCandidate(captured)).toBeNull();
    expect(adoption.adopt()).toBe(false);

    await adoption.prepare();
    adoption.acknowledgeIssues(true);
    adoption.authorizeReplacement(true);
    adoption.authorizeAdoption(true);
    const reading = adoption.importFile(file);
    expect(adoption.proposal()).toBeNull();
    expect(adoption.canAdopt()).toBe(false);
    expect(await reading).toBe(true);
    expect(models.history()).toHaveLength(1);
  });

  it('clears a rendered comparison selection on filtering and performs adoption only through the explicit actions', async () => {
    TestBed.configureTestingModule({
      imports: [AdoptionWorkspace],
      providers: [provideRouter([])],
    });
    const { file } = await acceptedReview();
    const adoption = TestBed.inject(AdoptionStore);
    const models = TestBed.inject(ModelStore);
    await models.importFile(
      new File(['{"metadata":{"featureIdentifier":"sample"},"prior":true}'], 'prior.json'),
    );
    await adoption.importFile(file);
    const fixture = TestBed.createComponent(AdoptionWorkspace);
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('button')].find(
        (item) => item.textContent?.trim() === label,
      )!;
    const click = (label: string) => {
      button(label).click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    click('Adoption Comparison');
    click('Prepare adoption proposal');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.textContent).toContain('Exact incoming candidate JSON');
    });
    const first = root.querySelector<HTMLButtonElement>('.rows button')!;
    first.click();
    fixture.detectChanges();
    expect(root.querySelector('.values')).not.toBeNull();
    const search = root.querySelector<HTMLInputElement>('#adoption-search')!;
    search.value = 'unmatched entry';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('.values')).toBeNull();
    click('Review and Adopt');
    expect(button('Adopt as working model').disabled).toBe(true);
    expect(root.querySelector<HTMLInputElement>('#authorize-adoption')!.disabled).toBe(true);
    for (const id of ['ack-adoption-issues', 'authorize-replacement', 'authorize-adoption']) {
      root.querySelector<HTMLInputElement>('#' + id)!.click();
      fixture.detectChanges();
    }
    click('Adopt as working model');
    expect(root.textContent).toContain('Candidate adopted as working revision R2.');
    expect(models.activeAdoption()?.resulting.revisionId).toBe(2);
  });
});
