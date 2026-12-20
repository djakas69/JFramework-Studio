import { createHash, webcrypto } from 'node:crypto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectAnalysis } from '../../analysis/analysis-import';
import { AnalysisStore } from '../../analysis/analysis-store';
import { artifactIdentity } from '../../evidence-package/evidence-selection';
import { emptyScope } from '../../evidence-package/feature-scope';
import { buildEvidencePackage } from '../../evidence-package/package-export';
import { inspectModel } from '../../model/model-import';
import { ModelStore } from '../../model/model-store';
import { AiWorkspaceStore } from '../ai-workspace-store';
import { importEvidencePackage } from '../evidence-package-input';
import { buildGenerationRequest, generationTask } from '../model-generation-request';
import { resolveCandidateLocation } from './candidate-inspection';
import { CandidateReviewStore } from './candidate-review-store';
import { importReviewRequest } from './review-request';
import { importReviewResponse } from './review-response';

const reportText = '\ufeff  source\r\n\tsecond\nthird line\rlast';
const requestName = 'scope.model-generation-request.v0.1.json';
const responseName = 'scope.model-generation-response.v0.1.json';

const jsonFile = (name: string, value: unknown) => new File([JSON.stringify(value, null, 2)], name);
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

async function fixtures() {
  const blob = new Blob([reportText]);
  const report = await inspectAnalysis(
    { name: 'report.txt', size: blob.size, lastModified: 0 },
    await blob.arrayBuffer(),
  );
  const baseline = artifactIdentity(report);
  const scope = {
    ...emptyScope,
    identifier: 'scope',
    name: 'Feature',
    objective: 'Review candidate',
    sourceTechnology: 'Source',
    targetTechnology: 'Target',
    included: ['included'],
    excluded: ['excluded'],
    mocked: ['mocked'],
    developerNotes: ['Developer declaration.'],
    openQuestions: ['Original question'],
    limitations: ['Original limit'],
  };
  const packageOutput = buildEvidencePackage(
    scope,
    [
      {
        id: 'E-001',
        label: 'Selected lines',
        reason: 'Reason for selection',
        locator: { filename: baseline.filename, sha256: baseline.sha256, startLine: 1, endLine: 3 },
      },
    ],
    baseline,
    report,
  )!;
  const imported = await importEvidencePackage(packageOutput.blob, packageOutput.filename);
  if (!('snapshot' in imported)) throw new Error(imported.error);
  const request = await buildGenerationRequest(imported.snapshot, {
    taskType: generationTask.type,
    additionalInstructions: '',
  });
  const trace = {
    modelLocation: '/useCaseModel/0',
    evidenceId: 'E-001',
    baselineSha256: baseline.sha256,
    startLine: 1,
    endLine: 2,
  };
  const response = {
    responseType: 'jframework-model-generation-response',
    formatVersion: '0.1',
    requestId: request.requestId,
    candidateModel: {
      metadata: {
        status: 'candidate',
        feature: scope.name,
        featureIdentifier: scope.identifier,
        baseline: { id: 'baseline', filename: baseline.filename, sha256: baseline.sha256 },
      },
      featureScope: { ...scope },
      useCaseModel: [{ id: 'U-1', name: 'First', 'a/b~c': 'escaped', empty: { '': 'empty key' } }],
      legacyModel: { useCaseModel: [{ originalId: 'U-2' }] },
      traceability: {
        claimLinks: [
          { modelLocation: 'U-1', evidenceTraceabilityIndex: 0 },
          { modelLocation: '/useCaseModel/0', evidenceTraceabilityIndex: 1 },
        ],
      },
      implementationReadiness: {
        status: 'pendingDeveloperReview',
        approvalEstablished: false,
        readinessEstablished: false,
      },
    },
    evidenceTraceability: [trace, { ...trace, modelLocation: 'U-1', startLine: 2, endLine: 3 }],
    interpretationsAndUncertainties: ['Behavior could depend on an external contract.'],
    openQuestions: ['What is the unresolved behavior?'],
    additionalEvidenceRequests: [
      { missingInformation: 'More source context', reason: 'Confirm behavior' },
    ],
    knownLimitations: ['Static evidence only.'],
    futureData: { text: 'Preserved extension.' },
  };
  return {
    request,
    response,
    requestFile: new File([request.blob], requestName),
    packageFile: new File([packageOutput.blob], packageOutput.filename),
  };
}
type FixtureResponse = Awaited<ReturnType<typeof fixtures>>['response'];

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('candidate review artifact import', () => {
  it('reads independently validated MVP 09 requests and hashes exact UTF-8 bytes', async () => {
    const { request } = await fixtures();
    const prefix = '\ufeff \n';
    const imported = await importReviewRequest(new Blob([prefix, request.blob]), requestName);
    expect(imported.requestId).toBe(request.requestId);
    expect(imported.artifact.sha256).toBe(digest(prefix + request.json));
    expect(imported.evidence.evidenceSelections[0]?.reason).toBe('Reason for selection');
    expect(Object.isFrozen(imported.evidence.featureScope.included)).toBe(true);
  });

  it('rejects a changed request identity and a contradictory embedded evidence mapping', async () => {
    const { request } = await fixtures();
    const changed = JSON.parse(request.json);
    changed.configuration.additionalInstructions = 'Changed with stale ID';
    await expect(importReviewRequest(jsonFile(requestName, changed), requestName)).rejects.toThrow(
      /request ID/,
    );
    const invalid = JSON.parse(request.json);
    invalid.evidencePackage.selectionMappings[0].startLineInContent = 2;
    await expect(importReviewRequest(jsonFile(requestName, invalid), requestName)).rejects.toThrow(
      /mapping/,
    );
  });

  it('rejects unsupported response formats and duplicate envelope or candidate properties', async () => {
    const { response } = await fixtures();
    await expect(
      importReviewResponse(
        jsonFile(responseName, { ...response, formatVersion: '0.2' }),
        responseName,
      ),
    ).rejects.toThrow(/unsupported response format/i);
    const text = JSON.stringify(response);
    for (const duplicate of [
      text.replace('"requestId":', '"requestId":"other","requestId":'),
      text.replace('"status":"candidate"', '"status":"approved","status":"candidate"'),
      text.replace('"evidenceId":"E-001"', '"evidenceId":"E-002","evidenceId":"E-001"'),
    ]) {
      await expect(importReviewResponse(new Blob([duplicate]), responseName)).rejects.toThrow(
        /duplicate JSON property/i,
      );
    }
    await expect(importReviewResponse(new Blob(['[]']), responseName)).rejects.toThrow(
      /JSON object/i,
    );
  });

  it('reads candidate pointers with strict escaping and resolves only unique indexed identifiers', async () => {
    const { response } = await fixtures();
    const candidateModel = {
      ...response.candidateModel,
      conceptualModel: [{ id: 'U-2', name: 'Ambiguous with historical identifier' }],
    };
    const imported = await importReviewResponse(
      jsonFile(responseName, { ...response, candidateModel }),
      responseName,
    );
    const candidate = imported.candidate!;
    const unique = resolveCandidateLocation(candidate, 'U-1');
    expect(unique).toMatchObject({
      target: { pointer: '/useCaseModel/0', section: 'useCaseModel', identifiers: ['U-1'] },
    });
    expect(resolveCandidateLocation(candidate, '/useCaseModel/0/a~1b~0c')).toMatchObject({
      target: { row: { node: { value: 'escaped' } } },
    });
    expect(resolveCandidateLocation(candidate, '/useCaseModel/0/empty/')).toMatchObject({
      target: { row: { node: { value: 'empty key' } } },
    });
    expect(resolveCandidateLocation(candidate, '')).toMatchObject({ target: { pointer: '' } });
    expect(resolveCandidateLocation(candidate, 'U-2')).toEqual({
      error: expect.stringMatching(/ambiguous/i),
    });
    for (const location of [
      '/useCaseModel/01',
      '/useCaseModel/-',
      '/useCaseModel/1',
      '/useCaseModel/0/~2',
      'missing',
    ]) {
      expect(resolveCandidateLocation(candidate, location)).toHaveProperty('error');
    }
  });
});

describe('isolated candidate review and approval', () => {
  let store: CandidateReviewStore;
  let analysis: AnalysisStore;
  let model: ModelStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(CandidateReviewStore);
    analysis = TestBed.inject(AnalysisStore);
    model = TestBed.inject(ModelStore);
  });

  it('accepts and exports a valid incomplete candidate with original artifacts, traces and developer decisions', async () => {
    const { requestFile, response } = await fixtures();
    const responseText = '\ufeff \r\n' + JSON.stringify(response, null, 2);
    const responseFile = new File([responseText], responseName);
    expect(model.model()).toBeNull();
    expect(analysis.document()).toBeNull();
    expect(await store.importResponse(responseFile)).toBe(true);
    expect(store.traces().map((trace) => trace.status)).toEqual([
      'awaiting-request',
      'awaiting-request',
    ]);
    expect(store.setAcceptance(true)).toBe(false);
    expect(await store.importRequest(requestFile)).toBe(true);
    expect(store.verification()).toBe('unavailable');
    expect(store.association()).toBe('matched');
    expect(store.findings().filter((item) => item.severity === 'error')).toEqual([]);
    expect(store.response()?.artifact.sha256).toBe(digest(responseText));
    expect(store.traces().map((trace) => trace.status)).toEqual(['valid', 'valid']);
    expect(store.traces()[0]?.target?.row.node.offset).toBe(
      store.traces()[1]?.target?.row.node.offset,
    );
    expect(store.traces()[0]?.evidence?.block.text).toBe(
      '\ufeff  source\r\n\tsecond\nthird line\r',
    );
    expect(store.traceReview(0).status).toBe('Not reviewed');
    expect(store.exportApproved()).toBeNull();

    store.updateTrace(0, { status: 'Supported', note: 'Read original lines.' });
    store.updateTrace(1, { status: 'Questionable' });
    store.updateEvidenceRequest(0, { status: 'Deferred', note: 'Source unavailable.' });
    expect(store.setAcceptance(true)).toBe(true);
    const download = store.exportApproved()!;
    const candidate = await download.candidate.blob.text();
    const review = JSON.parse(await download.review.blob.text());
    expect(candidate).toBe(
      JSON.stringify(response.candidateModel, null, 2).replaceAll('\n', '\n  '),
    );
    expect(review.originalResponse).toEqual(response);
    expect(review.originalRequest).toEqual(JSON.parse(await requestFile.text()));
    expect(review.requestIdentity.originalBytesSha256).toBe(digest(await requestFile.text()));
    expect(review.responseIdentity.originalBytesSha256).toBe(digest(responseText));
    expect(review.candidateAcceptance).toMatchObject({
      status: 'accepted-for-further-review',
      modelApprovalEstablished: false,
    });
    expect(review.traceReviews).toEqual([
      { evidenceTraceabilityIndex: 0, status: 'Supported', note: 'Read original lines.' },
      { evidenceTraceabilityIndex: 1, status: 'Questionable', note: '' },
    ]);
    expect(review.additionalEvidenceRequestReviews[0]).toMatchObject({
      status: 'Deferred',
      note: 'Source unavailable.',
    });
    expect(review.knownLimitations).toContain('Static evidence only.');
    expect(JSON.parse(candidate)).toEqual(response.candidateModel);
    expect(
      new TextDecoder('utf-8', { ignoreBOM: true }).decode(await responseFile.arrayBuffer()),
    ).toBe(responseText);
    expect(Object.isFrozen(store.response()?.artifact.data['candidateModel'])).toBe(true);
    expect(model.model()).toBeNull();
    expect(model.history()).toEqual([]);
  });

  const blocked: [string, (response: FixtureResponse) => unknown, RegExp][] = [
    ['missing fields', ({ knownLimitations: _unused, ...rest }) => rest, /knownLimitations/],
    [
      'wrong field type',
      (response) => ({ ...response, openQuestions: 'not an array' }),
      /openQuestions/,
    ],
    ['wrong request ID', (response) => ({ ...response, requestId: 'different' }), /does not match/],
    [
      'changed developer notes',
      (r) => {
        r.candidateModel.featureScope.developerNotes = ['AI rewrite'];
        return r;
      },
      /Changed Developer notes/,
    ],
    [
      'missing required model section',
      ({ candidateModel: { traceability: _unused, ...model }, ...r }) => ({
        ...r,
        candidateModel: model,
      }),
      /section traceability/,
    ],
    [
      'approved status',
      (r) => {
        r.candidateModel.metadata.status = 'approved';
        return r;
      },
      /status must be candidate/,
    ],
    [
      'readiness claim',
      (r) => {
        r.candidateModel.implementationReadiness.readinessEstablished = true;
        return r;
      },
      /readinessEstablished/,
    ],
    [
      'invalid claim index',
      (r) => {
        r.candidateModel.traceability.claimLinks[0]!.evidenceTraceabilityIndex = -1;
        return r;
      },
      /invalid zero-based/,
    ],
    [
      'contradictory claim location',
      (r) => {
        r.candidateModel.traceability.claimLinks[0]!.modelLocation = '/metadata';
        return r;
      },
      /inconsistent model location/,
    ],
  ];

  it.each(blocked)('blocks acceptance for %s', async (_title, replace, reason) => {
    const { requestFile, response } = await fixtures();
    await store.importRequest(requestFile);
    await store.importResponse(jsonFile(responseName, replace(response)));
    expect(
      store
        .findings()
        .some((finding) => finding.severity === 'error' && reason.test(finding.message)),
    ).toBe(true);
    expect(store.setAcceptance(true)).toBe(false);
    expect(store.exportApproved()).toBeNull();
  });

  it.each([
    [{ evidenceId: 'unknown' }, /absent/],
    [{ baselineSha256: 'a'.repeat(64) }, /SHA-256 differs/],
    [{ endLine: 4 }, /outside the selected/],
    [{ startLine: 1.5 }, /inclusive range/],
    [{ modelLocation: '/useCaseModel/7' }, /does not resolve/],
  ] as const)('reports trace-specific integrity errors for %j', async (change, message) => {
    const { requestFile, response } = await fixtures();
    Object.assign(response.evidenceTraceability[0]!, change);
    await store.importRequest(requestFile);
    await store.importResponse(jsonFile(responseName, response));
    expect(store.traces()[0]?.status).toBe('invalid');
    expect(store.traces()[0]?.errors).toEqual(
      expect.arrayContaining([expect.stringMatching(message)]),
    );
    expect(store.traces()[1]?.status).toBe('valid');
    expect(store.setAcceptance(true)).toBe(false);
  });

  it('verifies source against the matching report and keeps the existing model, revision and history', async () => {
    const { requestFile, response } = await fixtures();
    await model.importFile(new File(['{"metadata":{"feature":"Working model"}}'], 'working.json'));
    const prior = model.model()!;
    const edited = inspectModel(prior.file, '{"metadata":{"feature":"Working revision 2"}}');
    if (!('model' in edited)) throw new Error('Test model is invalid');
    expect(
      model.commitRevision(model.revision(), edited.model, {
        transaction: 'sample',
        operation: 'edit',
        reason: 'Existing edit',
        locations: [],
        validation: 'valid',
      }),
    ).toBe(true);
    const history = model.history();
    const revision = model.revision();

    await store.importRequest(requestFile);
    await store.importResponse(jsonFile(responseName, response));
    expect(store.setAcceptance(true)).toBe(true);
    await analysis.importFile(new File([reportText], 'report.txt'));
    expect(store.verification()).toBe('verified');
    expect(store.verifiedReportRevision()).toBe(analysis.revision());
    expect(store.exportApproved()).toBeNull();
    expect(store.setAcceptance(true)).toBe(true);
    expect(store.exportApproved()).toBeTruthy();
    expect(model.model()).toBe(edited.model);
    expect(model.original()).toBe(prior);
    expect(model.activeId()).toBe(2);
    expect(model.revision()).toBe(revision);
    expect(model.history()).toEqual(history);
  });

  it('accepts only approved session requests and invalidates decisions and approval on replacement', async () => {
    const { packageFile, response } = await fixtures();
    const workspace = TestBed.inject(AiWorkspaceStore);
    await workspace.importFile(packageFile);
    await workspace.prepare();
    expect(await store.useApprovedRequest()).toBe(false);
    workspace.approve(true);
    expect(await store.useApprovedRequest()).toBe(true);
    await store.importResponse(jsonFile(responseName, response));
    store.updateTrace(0, { status: 'Supported' });
    store.updateEvidenceRequest(0, { status: 'Resolved' });
    expect(store.setAcceptance(true)).toBe(true);
    store.updateTrace(0, { note: 'Updated review' });
    expect(store.exportApproved()).toBeNull();
    expect(store.setAcceptance(true)).toBe(true);
    store.updateEvidenceRequest(0, { status: 'Rejected' });
    expect(store.accepted()).toBe(false);
    expect(store.setAcceptance(true)).toBe(true);
    const loading = store.importResponse(jsonFile(responseName, response));
    expect(store.exportApproved()).toBeNull();
    expect(store.requestReview(0).status).toBe('Open');
    expect(store.traceReview(0).status).toBe('Not reviewed');
    expect(await loading).toBe(true);
    store.closeRequest();
    expect(store.canAccept()).toBe(false);
    expect(store.traces()[0]?.status).toBe('awaiting-request');
  });
});
