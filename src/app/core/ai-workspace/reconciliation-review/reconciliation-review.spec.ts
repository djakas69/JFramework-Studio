import { createHash, webcrypto } from 'node:crypto';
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
