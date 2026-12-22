import { createHash, webcrypto } from 'node:crypto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectAnalysis } from '../analysis/analysis-import';
import { AnalysisStore } from '../analysis/analysis-store';
import { CandidateReviewStore } from '../ai-workspace/candidate-review/candidate-review-store';
import { serializeCandidateReview } from '../ai-workspace/candidate-review/candidate-review-export';
import { importReviewRequest } from '../ai-workspace/candidate-review/review-request';
import { importReviewResponse } from '../ai-workspace/candidate-review/review-response';
import { reviewTraceability } from '../ai-workspace/candidate-review/traceability-review';
import { importEvidencePackage } from '../ai-workspace/evidence-package-input';
import { buildGenerationRequest, generationTask } from '../ai-workspace/model-generation-request';
import { artifactIdentity } from '../evidence-package/evidence-selection';
import { emptyScope } from '../evidence-package/feature-scope';
import { buildEvidencePackage } from '../evidence-package/package-export';
import { ModelStore } from '../model/model-store';
import { DeveloperIntentStore } from './developer-intent-store';
import { importIntentContext } from './intent-context';
import { constraintCategories } from './intent-decisions';

const reportText = '  first\r\n\tsecond\nlast';
const originalQuestion = '  Preserve the question wording?\nIncluding whitespace.  ';
const originalScope = {
  ...emptyScope,
  identifier: 'sample',
  name: 'Example feature',
  objective: 'Review scope',
  included: ['Existing use case'],
  excluded: ['Excluded feature'],
  openQuestions: ['Original developer scope question'],
};
const filename = 'sample.candidate-review.v0.1.json';
const declare = {
  title: 'Target decision',
  statement: 'Use the chosen target behavior.',
  rationale: 'Align with the feature goal.',
};

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const jsonFile = (name: string, value: unknown) => new File([JSON.stringify(value)], name);

async function fixture(questions = [originalQuestion, 'Second question?']) {
  const blob = new Blob([reportText]);
  const document = await inspectAnalysis(
    { name: 'report.txt', size: blob.size, lastModified: 0 },
    await blob.arrayBuffer(),
  );
  const baseline = artifactIdentity(document);
  const reference = {
    evidenceId: 'E-001',
    baselineSha256: baseline.sha256,
    startLine: 1,
    endLine: 2,
  };
  const input = buildEvidencePackage(
    originalScope,
    [
      {
        id: 'E-001',
        label: 'Original range',
        reason: 'Observe behavior',
        locator: { filename: baseline.filename, sha256: baseline.sha256, startLine: 1, endLine: 2 },
      },
    ],
    baseline,
    document,
  )!;
  const parsed = await importEvidencePackage(input.blob, input.filename);
  if (!('snapshot' in parsed)) throw new Error(parsed.error);
  const output = await buildGenerationRequest(parsed.snapshot, {
    taskType: generationTask.type,
    additionalInstructions: '',
  });
  const request = await importReviewRequest(output.blob, output.filename);
  const responseData = {
    responseType: 'jframework-model-generation-response',
    formatVersion: '0.1',
    requestId: output.requestId,
    candidateModel: {
      metadata: {
        status: 'candidate',
        baseline: { id: 'base', filename: baseline.filename, sha256: baseline.sha256 },
      },
      featureScope: originalScope,
      useCaseModel: [{ id: 'UC-01', name: 'Example' }],
      traceability: {
        claimLinks: [{ modelLocation: '/useCaseModel/0', evidenceTraceabilityIndex: 0 }],
      },
    },
    evidenceTraceability: [{ ...reference, modelLocation: '/useCaseModel/0' }],
    interpretationsAndUncertainties: ['Maybe.'],
    openQuestions: questions,
    additionalEvidenceRequests: [
      { missingInformation: 'More lines', reason: 'Resolve open context.' },
    ],
    knownLimitations: ['Original limitation.'],
  };
  const responseFile = jsonFile('response.json', responseData);
  const response = await importReviewResponse(responseFile, responseFile.name);
  const review = serializeCandidateReview(
    request,
    response,
    [],
    reviewTraceability(response, request.evidence).traces,
    'unavailable',
    {},
    { 0: { status: 'Deferred', note: 'Later iteration.' } },
  );
  const file = new File([review.review.blob], filename);
  return {
    file,
    reference,
    responseData,
    responseFile,
    requestFile: new File([output.blob], output.filename),
    raw: await file.text(),
  };
}

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('Candidate Review Package context', () => {
  it('retains the original review bytes, declared provenance, candidate and question wording', async () => {
    const { file, raw, responseData } = await fixture();
    const prefix = '\ufeff \n';
    const imported = await importIntentContext(new Blob([prefix, file]), filename);
    expect(imported.artifact.sha256).toBe(sha(prefix + raw));
    expect(imported.candidateSha256).toBe(sha(imported.candidate.model.text));
    expect(JSON.parse(imported.candidate.model.text)).toEqual(responseData.candidateModel);
    expect(imported.questions).toEqual([
      { id: 'Q-001', index: 0, text: originalQuestion },
      { id: 'Q-002', index: 1, text: 'Second question?' },
    ]);
    expect(imported.evidenceRequests[0]).toMatchObject({
      status: 'Deferred',
      note: 'Later iteration.',
    });
    expect(Object.isFrozen(imported.request.evidence.featureScope.openQuestions)).toBe(true);
    expect(imported.request.evidence.featureScope.openQuestions).toEqual(
      originalScope.openQuestions,
    );
    expect(imported.traces[0]?.status).toBe('valid');
  });

  it.each([
    ['unsupported package version', { formatVersion: '0.2' }, /unsupported.*version/i],
    ['candidate approval', { candidateAcceptance: { status: 'approved' } }, /further review/],
    ['missing reviews', { traceReviews: [] }, /one evidenceTraceabilityIndex/],
    [
      'invalid request review index',
      {
        additionalEvidenceRequestReviews: [
          { additionalEvidenceRequestIndex: 2, status: 'Deferred', note: '' },
        ],
      },
      /invalid.*index/i,
    ],
    [
      'invalid trace review status',
      { traceReviews: [{ evidenceTraceabilityIndex: 0, status: 'Accepted', note: '' }] },
      /invalid.*record/i,
    ],
  ] as const)('rejects %s', async (_title, patch, message) => {
    const { raw } = await fixture();
    await expect(
      importIntentContext(jsonFile(filename, { ...JSON.parse(raw), ...patch }), filename),
    ).rejects.toThrow(message);
  });

  it('recomputes association and ignores a false claim of complete validation', async () => {
    const { raw } = await fixture();
    const badId = JSON.parse(raw);
    badId.originalResponse.requestId = 'MGR-other';
    await expect(importIntentContext(jsonFile(filename, badId), filename)).rejects.toThrow(
      /associate/,
    );
    const missingMapping = JSON.parse(raw);
    missingMapping.originalRequest.evidencePackage.selectionMappings = [];
    await expect(importIntentContext(jsonFile(filename, missingMapping), filename)).rejects.toThrow(
      /mapping/,
    );
    const trace = JSON.parse(raw);
    trace.originalResponse.evidenceTraceability[0].endLine = 3;
    await expect(importIntentContext(jsonFile(filename, trace), filename)).rejects.toThrow(
      /integrity/,
    );
    const spoof = JSON.parse(raw);
    spoof.validationSummary.validLocators++;
    await expect(importIntentContext(jsonFile(filename, spoof), filename)).rejects.toThrow(
      /summary/,
    );
  });
});

describe('Developer Intent Workspace store', () => {
  let store: DeveloperIntentStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(DeveloperIntentStore);
  });

  it('creates stable local IDs with and without original questions and does not reuse deletions', async () => {
    const { file } = await fixture();
    expect(await store.importFile(file)).toBe(true);
    const first = store.create({ questionIds: ['Q-001'] })!;
    expect(first).toMatchObject({
      id: 'DI-001',
      questionIds: ['Q-001'],
      status: 'Draft',
      featureId: 'sample',
    });
    expect(store.questionReview('Q-001').status).toBe('Open');
    expect(store.remove(first.id)).toBe(true);
    expect(store.create()?.id).toBe('DI-002');
    const without = await fixture([]);
    expect(await store.importFile(without.file, true)).toBe(true);
    expect(store.create()).toMatchObject({ id: 'DI-001', questionIds: [] });
  });

  it('validates explicit candidate and evidence links before decision approval or export', async () => {
    const { file, reference } = await fixture();
    await store.importFile(file);
    const { id } = store.create({ modelLocations: ['/useCaseModel/0'] })!;
    store.edit(id, { ...declare, evidenceReferences: [reference] });
    expect(store.approveDecision(id)).toEqual([]);
    store.edit(id, {
      modelLocations: ['/useCaseModel/1'],
      evidenceReferences: [{ ...reference, endLine: 3 }],
    });
    expect(store.decisions()[0]?.status).toBe('Proposed');
    expect(store.approveDecision(id)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/does not resolve/),
        expect.stringMatching(/outside the selected/),
      ]),
    );
    expect(store.canPrepare()).toBe(false);
    store.edit(id, {
      modelLocations: ['UC-01'],
      evidenceReferences: [{ ...reference, evidenceId: 'absent' }],
    });
    expect(store.approveDecision(id)[0]).toMatch(/absent from the original/);
    store.edit(id, { evidenceReferences: [reference] });
    expect(store.approveDecision(id)).toEqual([]);
  });

  it('requires explicit question reasoning and keeps answer and decision approval separate', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    expect(store.setQuestion('Q-001', { status: 'Answered' })).toMatch(/needs a resolution/);
    expect(store.setQuestion('Q-002', { status: 'Deferred' })).toMatch(/reason/);
    expect(store.setQuestion('Q-002', { status: 'Not applicable' })).toMatch(/reason/);
    expect(store.setQuestion('Q-002', { status: 'Deferred', note: 'More evidence needed.' })).toBe(
      '',
    );
    expect(store.setQuestion('Q-002', { note: '' })).toMatch(/reason/);
    expect(store.questionReview('Q-002').note).toBe('More evidence needed.');
    const { id } = store.create({ questionIds: ['Q-001'] })!;
    store.edit(id, declare);
    expect(store.setQuestion('Q-001', { status: 'Answered' })).toBe('');
    expect(store.decisions()[0]?.status).toBe('Draft');
    expect(store.approveDecision(id)).toEqual([]);
    expect(store.setQuestion('Q-001', { status: 'Open' })).toBe('');
    expect(store.decisions()[0]?.status).toBe('Approved');
  });

  it('records approval, invalidation and withdrawal as distinct revisions', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    const { id } = store.create()!;
    expect(store.approveDecision(id)).toHaveLength(3);
    store.edit(id, declare);
    expect(store.approveDecision(id)).toEqual([]);
    expect(store.remove(id)).toBe(false);
    expect(store.setStatus(id, 'Rejected')).toBe(false);
    store.edit(id, { rationale: 'Revised rationale.' });
    expect(store.decisions()[0]?.status).toBe('Proposed');
    expect(store.approveDecision(id)).toEqual([]);
    expect(store.withdraw(id)).toBe(true);
    expect(
      store
        .history()
        .map(({ revision, event, previousStatus }) => [revision, event, previousStatus]),
    ).toEqual([
      [1, 'Created', null],
      [2, 'Edited', 'Draft'],
      [3, 'Approved', 'Draft'],
      [4, 'Edited', 'Approved'],
      [5, 'Approved', 'Proposed'],
      [6, 'Approval withdrawn', 'Approved'],
    ]);
    expect(store.history()[2]?.snapshot?.rationale).toBe(declare.rationale);
  });

  it('uses categorized constraint decisions and reports explicit conflicts without changing scope', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    const constraint = store.create({ type: 'Constraint' })!;
    store.edit(constraint.id, declare);
    expect(store.approveDecision(constraint.id)[0]).toMatch(/constraint category/);
    store.edit(constraint.id, {
      constraintCategory: constraintCategories[3],
      constraintScope: 'Target behavior',
      scopeTarget: 'Session data',
    });
    expect(store.approveDecision(constraint.id)).toEqual([]);
    const addition = store.create({ type: 'Add' })!;
    store.edit(addition.id, { ...declare, scopeTarget: 'New behavior' });
    const removal = store.create({ type: 'Exclude' })!;
    store.edit(removal.id, { ...declare, scopeTarget: ' new  behavior ' });
    expect(
      store
        .findings()
        .some(
          (finding) => finding.severity === 'manual' && finding.message.includes('conflicting'),
        ),
    ).toBe(true);
    expect(store.approveDecision(addition.id)).toEqual([]);
    expect(store.approveDecision(removal.id)[0]).toMatch(/opposite operation/);
    expect(store.context()?.request.evidence.featureScope).toEqual(originalScope);
  });

  it('requires explicit replacement consent and clears state only after valid replacement', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    store.create();
    const before = store.context();
    expect(store.requiresConfirmation()).toBe(true);
    expect(await store.importFile(file)).toBe(false);
    expect(store.close()).toBe(false);
    expect(await store.importFile(new File(['broken'], 'bad.json'), true)).toBe(false);
    expect(store.context()).toBe(before);
    expect(store.decisions()).toHaveLength(1);
    expect(await store.importFile(file, true)).toBe(true);
    expect(store.context()).not.toBe(before);
    expect(store.decisions()).toEqual([]);
    expect(store.history()).toEqual([]);
  });

  it('exports the exact approved snapshot with unresolved items and leaves original artifacts and Model Store intact', async () => {
    const { file, raw } = await fixture();
    const model = TestBed.inject(ModelStore);
    await model.importFile(new File(['{"metadata":{"feature":"Working model"}}'], 'model.json'));
    const active = model.model();
    const history = model.history();
    await store.importFile(file);
    const { id } = store.create({ type: 'Add', questionIds: ['Q-001'] })!;
    store.edit(id, { ...declare, scopeTarget: 'New functionality' });
    store.approveDecision(id);
    expect(store.setQuestion('Q-002', { note: 'Evidence needed.', status: 'Deferred' })).toBe('');
    store.create({ type: 'Constraint' });
    expect(await store.prepare()).toBe(true);
    expect(store.exportApproved()).toBeNull();
    store.approveExport(true);
    const result = store.exportApproved()!;
    const json = JSON.parse(await result.blob.text());
    expect(result.filename).toBe('sample.developer-intent.v0.1.json');
    expect(json.packageId).toBe(result.id);
    expect(json.candidateReview).toEqual(JSON.parse(raw));
    expect(json.candidateReviewIdentity.originalBytesSha256).toBe(sha(raw));
    expect(json.decisions.map((item: { status: string }) => item.status)).toEqual([
      'Approved',
      'Draft',
    ]);
    expect(json.scopeChangeProposals[0]).toMatchObject({
      decisionId: id,
      action: 'Add functionality',
    });
    expect(json.questions[1]).toMatchObject({
      id: 'Q-002',
      originalQuestionIndex: 1,
      status: 'Deferred',
      note: 'Evidence needed.',
    });
    expect(json.unresolvedQuestionIds).toEqual(['Q-001', 'Q-002']);
    expect(json.decisionHistory).toEqual(store.history());
    expect(await file.text()).toBe(raw);
    expect(model.model()).toBe(active);
    expect(model.history()).toEqual(history);
    expect(store.context()?.response.status).toBe('candidate');
    store.setQuestion('Q-002', { note: 'New reason' });
    expect(store.prepared()).toBeNull();
    expect(store.exportApproved()).toBeNull();
  });

  it('reuses an accepted session review and independently verifies an open report', async () => {
    const { responseFile, requestFile } = await fixture();
    const reviews = TestBed.inject(CandidateReviewStore);
    await reviews.importRequest(requestFile);
    await reviews.importResponse(responseFile);
    expect(await store.useSession()).toBe(false);
    reviews.setAcceptance(true);
    expect(await store.useSession()).toBe(true);
    expect(store.verification()).toBe('unavailable');
    const analysis = TestBed.inject(AnalysisStore);
    await analysis.importFile(new File([reportText], 'report.txt'));
    expect(store.verification()).toBe('verified');
    expect(store.reportRevision()).toBe(analysis.revision());
  });
});
