import { createHash, webcrypto } from 'node:crypto';
import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectAnalysis } from '../../analysis/analysis-import';
import { AnalysisStore } from '../../analysis/analysis-store';
import { DeveloperIntentStore } from '../../developer-intent/developer-intent-store';
import { artifactIdentity } from '../../evidence-package/evidence-selection';
import { emptyScope } from '../../evidence-package/feature-scope';
import { buildEvidencePackage } from '../../evidence-package/package-export';
import { ModelStore } from '../../model/model-store';
import { CandidateReviewStore } from '../candidate-review/candidate-review-store';
import { importEvidencePackage } from '../evidence-package-input';
import { buildGenerationRequest, generationTask } from '../model-generation-request';
import { importReconciliationInput } from './reconciliation-input';
import { buildReconciliationRequest } from './reconciliation-request';
import { ReconciliationStore } from './reconciliation-store';

const reportText = 'first\r\n\tsecond\nthird';
const reports = 'report.txt';
const scope = {
  ...emptyScope,
  identifier: 'sample',
  name: 'Sample',
  objective: 'Review target behavior',
  included: ['First case'],
  developerNotes: ['Original developer scope.'],
};
const originalQuestion = 'What should the target preserve?';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

async function fixture(withRepairedDraft = false) {
  const blob = new Blob([reportText]);
  const document = await inspectAnalysis(
    { name: reports, size: blob.size, lastModified: 0 },
    await blob.arrayBuffer(),
  );
  const baseline = artifactIdentity(document);
  const reference = {
    evidenceId: 'E-001',
    baselineSha256: baseline.sha256,
    startLine: 1,
    endLine: 2,
  };
  const packaged = buildEvidencePackage(
    scope,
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
  const evidence = await importEvidencePackage(packaged.blob, packaged.filename);
  if (!('snapshot' in evidence)) throw new Error(evidence.error);
  const generation = await buildGenerationRequest(evidence.snapshot, {
    taskType: generationTask.type,
    additionalInstructions: '',
  });
  const response = {
    responseType: 'jframework-model-generation-response',
    formatVersion: '0.1',
    requestId: generation.requestId,
    candidateModel: {
      metadata: {
        status: 'candidate',
        baseline: { id: 'base', filename: baseline.filename, sha256: baseline.sha256 },
      },
      featureScope: scope,
      useCaseModel: [{ id: 'UC-01', name: 'Example' }],
      traceability: {
        claimLinks: [{ modelLocation: '/useCaseModel/0', evidenceTraceabilityIndex: 0 }],
      },
    },
    evidenceTraceability: [{ ...reference, modelLocation: '/useCaseModel/0' }],
    interpretationsAndUncertainties: ['Behavior could differ in other call paths.'],
    openQuestions: [originalQuestion],
    additionalEvidenceRequests: [
      { missingInformation: 'More lines', reason: 'Resolve open context.' },
    ],
    knownLimitations: ['Original evidence is partial.'],
  };
  const reviews = TestBed.inject(CandidateReviewStore);
  await reviews.importRequest(new File([generation.blob], generation.filename));
  await reviews.importResponse(new File([JSON.stringify(response)], 'response.json'));
  reviews.updateEvidenceRequest(0, { status: 'Deferred', note: 'Follow up later.' });
  if (!reviews.setAcceptance(true)) throw new Error('Review fixture was rejected.');
  const intent = TestBed.inject(DeveloperIntentStore);
  if (!(await intent.useSession())) throw new Error('Review fixture could not be imported.');
  const first = intent.create({
    type: 'Change',
    questionIds: ['Q-001'],
    modelLocations: ['UC-01'],
  })!;
  if (withRepairedDraft)
    intent.edit(first.id, { evidenceReferences: [{ ...reference, startLine: 0 }] });
  intent.edit(first.id, {
    title: 'Target change',
    statement: 'Use the approved target behavior.',
    rationale: 'Meet the feature objective.',
    evidenceReferences: [reference],
    scopeTarget: 'First case',
  });
  if (intent.approveDecision(first.id).length) throw new Error('First decision fixture invalid.');
  const second = intent.create({ type: 'Constraint' })!;
  intent.edit(second.id, {
    title: 'Proposed constraint',
    statement: 'Suggested limits',
    rationale: 'To be reviewed.',
    scopeTarget: 'Target interface',
    constraintCategory: 'Functional',
    constraintScope: 'Target boundary',
  });
  intent.setStatus(second.id, 'Proposed');
  intent.setQuestion('Q-001', { note: 'The exact target behavior still needs developer review.' });
  if (!(await intent.prepare())) throw new Error('Intent fixture could not be prepared.');
  intent.approveExport(true);
  const output = intent.exportApproved()!;
  const text = await output.blob.text();
  return { file: new File([output.blob], output.filename), text, response, intent };
}

interface MutableManifest {
  formatVersion: string;
  requestIdentity: { requestId: string };
  candidateIdentity: { extractedJsonSha256: string };
  validationSummary: { findings: unknown[]; blockingFindings: number };
  questions: { originalText: string; status: string }[];
  scopeChangeProposals: { decisionId: string; status: string }[];
  unresolvedQuestionIds: string[];
  decisions: {
    modelLocations: string[];
    evidenceReferences: { endLine: number }[];
    status: string;
    revision: number;
  }[];
  decisionHistory: {
    sequence: number;
    event: string;
    snapshot: { status: string; title: string };
    previousStatus: string;
  }[];
}

function amended(text: string, change: (manifest: MutableManifest) => void): File {
  const { packageId: _package, candidateReview: _review, ...manifest } = JSON.parse(text);
  change(manifest as MutableManifest);
  const review = findNodeAtLocation(parseTree(text)!, ['candidateReview'])!;
  const packageId = 'DIP-' + sha(JSON.stringify(manifest));
  const result =
    JSON.stringify({ packageId, ...manifest }, null, 2).slice(0, -2) +
    `,\n  "candidateReview": ${text.slice(review.offset, review.offset + review.length)}\n}\n`;
  return new File([result], 'alternate.developer-intent.v0.1.json');
}

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  TestBed.configureTestingModule({});
});
afterEach(() => vi.unstubAllGlobals());

describe('independent reconciliation input validation', () => {
  it('retains a repaired historical draft without treating it as approved intent', async () => {
    const { file } = await fixture(true);
    const input = await importReconciliationInput(file, file.name);
    expect(input.historyCount).toBe(7);
    expect(input.decisions[0]?.evidenceReferences[0]?.startLine).toBe(1);
    expect(input.decisions[0]?.revision).toBe(4);
  });

  it('validates original bytes, candidate identity, operative revisions and unresolved source context offline', async () => {
    const { file, text, response } = await fixture();
    const prefix = '\ufeff \n';
    const input = await importReconciliationInput(new Blob([prefix, file]), file.name);
    expect(input.artifact.sha256).toBe(sha(prefix + text));
    expect(input.artifact.byteSize).toBe(file.size + Buffer.byteLength(prefix));
    expect(input.decisions.map((item) => [item.id, item.revision, item.status])).toEqual([
      ['DI-001', 3, 'Approved'],
      ['DI-002', 3, 'Proposed'],
    ]);
    expect(input.historyCount).toBe(6);
    expect(input.proposals.map((item) => item.status)).toEqual(['Approved', 'Proposed']);
    expect(input.questions[0]).toMatchObject({
      status: 'Open',
      originalText: originalQuestion,
      decisionIds: ['DI-001'],
    });
    expect(input.context.evidenceRequests[0]).toMatchObject({
      status: 'Deferred',
      note: 'Follow up later.',
    });
    expect(JSON.parse(input.context.candidate.model.text)).toEqual(response.candidateModel);
    expect(input.context.candidateSha256).toBe(sha(input.context.candidate.model.text));
    expect(Object.isFrozen(input.decisions[0]?.evidenceReferences)).toBe(true);
    expect(TestBed.inject(ModelStore).model()).toBeNull();
    expect(TestBed.inject(AnalysisStore).document()).toBeNull();
  });

  const corruptions: [string, (manifest: MutableManifest) => void, RegExp][] = [
    [
      'future package format',
      (p) => {
        p.formatVersion = '0.7';
      },
      /unsupported.*version/i,
    ],
    [
      'request identity',
      (p) => {
        p.requestIdentity.requestId = 'MGR-other';
      },
      /identity differs/,
    ],
    [
      'candidate extraction digest',
      (p) => {
        p.candidateIdentity.extractedJsonSha256 = 'a'.repeat(64);
      },
      /Candidate identity disagrees/,
    ],
    [
      'unresolved issue list',
      (p) => {
        p.unresolvedQuestionIds = [];
      },
      /question IDs disagree/,
    ],
    [
      'question wording',
      (p) => {
        p.questions[0]!.originalText = 'Replaced wording';
      },
      /Question Q-001/,
    ],
    [
      'model location',
      (p) => {
        p.decisions[0]!.modelLocations = ['/useCaseModel/9'];
      },
      /Candidate link.*does not resolve/,
    ],
    [
      'evidence range',
      (p) => {
        p.decisions[0]!.evidenceReferences[0]!.endLine = 3;
      },
      /outside the selected/,
    ],
    [
      'scope approval',
      (p) => {
        p.scopeChangeProposals[1]!.status = 'Approved';
      },
      /Scope proposals disagree/,
    ],
    [
      'approval transition',
      (p) => {
        p.decisionHistory[2]!.event = 'Status changed';
      },
      /explicit approval lifecycle/,
    ],
    [
      'history snapshot',
      (p) => {
        p.decisionHistory[2]!.snapshot.title = 'New approved title';
      },
      /Approval requires.*unchanged content/,
    ],
    [
      'history sequence',
      (p) => {
        p.decisionHistory[1]!.sequence = 8;
      },
      /invalid sequence/i,
    ],
    [
      'latest revision',
      (p) => {
        p.decisions[0]!.revision = 4;
      },
      /latest history revisions/,
    ],
  ];

  it.each(corruptions)(
    'rejects invalid %s even with a recomputed package ID',
    async (_, change, message) => {
      const { text } = await fixture();
      const invalid = amended(text, change);
      await expect(importReconciliationInput(invalid, invalid.name)).rejects.toThrow(message);
    },
  );

  it('rejects malformed or duplicate JSON and a mismatched package fingerprint', async () => {
    const { text } = await fixture();
    for (const [invalid, message] of [
      ['broken JSON', /valid JSON/],
      ['{"packageId":"first","packageId":"second"}', /duplicate JSON property/],
      [text.replace(/DIP-[a-f0-9]{64}/, 'DIP-incorrect'), /manifest identity/],
    ] as const) {
      await expect(importReconciliationInput(new Blob([invalid]), 'invalid.json')).rejects.toThrow(
        message,
      );
    }
  });

  it('revalidates the embedded context and ignores an imported success summary', async () => {
    const { text } = await fixture();
    const corrupted = text.replace('"startLineInContent": 1', '"startLineInContent": 9');
    expect(corrupted).not.toBe(text);
    await expect(importReconciliationInput(new Blob([corrupted]), 'invalid.json')).rejects.toThrow(
      /mapping/i,
    );
  });
});

describe('deterministic reconciliation request and export approval', () => {
  it('reuses only the approved session export and strips unapproved decisions and scope proposals from operative intent', async () => {
    const { intent, text, response } = await fixture();
    const store = TestBed.inject(ReconciliationStore);
    intent.approveExport(false);
    expect(await store.useSession()).toBe(false);
    intent.approveExport(true);
    expect(await store.useSession()).toBe(true);
    expect(await store.prepare()).toBe(true);
    expect(store.exportApproved()).toBeNull();
    const request = store.prepared()!;
    store.approve(true);
    const exported = store.exportApproved()!;
    expect(exported).toBe(request);
    expect(await exported.blob.text()).toBe(request.json);
    expect(exported.blob.size).toBe(Buffer.byteLength(request.json));
    expect(exported.filename).toBe('sample.model-reconciliation-request.v0.1.json');
    const data = JSON.parse(exported.json);
    expect(data.sourceIntentPackage.originalBytesSha256).toBe(sha(text));
    expect(data.operativeIntent.approvedDecisions).toEqual([
      { decisionId: 'DI-001', revision: 3, decisionPointer: '/intentPackage/decisions/0' },
    ]);
    expect(data.operativeIntent.approvedScopeChanges).toEqual([
      {
        decisionId: 'DI-001',
        revision: 3,
        proposalPointer: '/intentPackage/scopeChangeProposals/0',
      },
    ]);
    expect(data.operativeIntent.approvedConstraints).toEqual([]);
    expect(data.operativeIntent.affectedCandidateLocations).toEqual([
      {
        decisionId: 'DI-001',
        revision: 3,
        declaredLocation: 'UC-01',
        candidatePointer: '/useCaseModel/0',
      },
    ]);
    expect(data.nonOperativeDecisionContext).toMatchObject([
      { decisionId: 'DI-002', status: 'Proposed' },
    ]);
    expect(data.intentPackage).toEqual(JSON.parse(text));
    expect(data.intentPackage.candidateReview.originalResponse).toEqual(response);
    expect(data.unresolvedIssues.questions).toEqual([
      { questionId: 'Q-001', questionPointer: '/intentPackage/questions/0' },
    ]);
    expect(data.unresolvedIssues.dependencies).toEqual([
      {
        decisionId: 'DI-001',
        revision: 3,
        kind: 'question',
        targetId: 'Q-001',
        targetStatus: 'Open',
      },
    ]);
    expect(data.responseContract.fields).toHaveProperty('decisionReconciliationResults');
    expect(data.instructions).toContain('Do not generate implementation code');
    expect(intent.decisions()[1]?.status).toBe('Proposed');
  });

  it('creates identical bytes and ID for the same input and configuration, including a renamed import', async () => {
    const { file } = await fixture();
    const a = await importReconciliationInput(file, file.name);
    const b = await importReconciliationInput(file, 'renamed.json');
    const config = { additionalInstructions: 'Use the described target.\n' };
    const [first, repeated, changed] = await Promise.all([
      buildReconciliationRequest(a, config),
      buildReconciliationRequest(b, config),
      buildReconciliationRequest(a, {
        additionalInstructions: config.additionalInstructions.trim(),
      }),
    ]);
    expect(first.requestId).toBe(repeated.requestId);
    expect(first.json).toBe(repeated.json);
    expect(changed.requestId).not.toBe(first.requestId);
  });

  it('invalidates exact approval after configuration changes and immediately drops stale context for invalid replacement', async () => {
    const { file } = await fixture();
    const store = TestBed.inject(ReconciliationStore);
    await store.importFile(file);
    await store.prepare();
    store.approve(true);
    const original = store.prepared()!;
    expect(await store.prepare()).toBe(true);
    expect(store.prepared()).toBe(original);
    store.setAdditionalInstructions('Give reasons for partial outcomes.');
    expect(store.prepared()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    const preparing = store.prepare();
    store.setAdditionalInstructions('Another instruction.');
    expect(await preparing).toBe(false);
    await store.prepare();
    store.approve(true);
    const invalid = store.importFile(new File(['broken'], 'bad.json'));
    expect(store.context()).toBeNull();
    expect(store.prepared()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    expect(await invalid).toBe(false);
    expect(store.input().kind).toBe('failed');
    expect(store.configuration().additionalInstructions).toBe('');
    const loading = store.importFile(file);
    store.close();
    expect(await loading).toBe(false);
    expect(store.context()).toBeNull();
  });

  it('preserves active model and analysis state while preparing an unchanged candidate', async () => {
    const { file, text, response } = await fixture();
    const models = TestBed.inject(ModelStore);
    const analysis = TestBed.inject(AnalysisStore);
    await models.importFile(new File(['{"metadata":{"feature":"Working model"}}'], 'model.json'));
    await analysis.importFile(new File([reportText], reports));
    const active = models.model();
    const history = models.history();
    const document = analysis.document();
    const store = TestBed.inject(ReconciliationStore);
    await store.importFile(file);
    await store.prepare();
    store.approve(true);
    expect(JSON.parse(store.context()!.context.candidate.model.text)).toEqual(
      response.candidateModel,
    );
    expect(models.model()).toBe(active);
    expect(models.history()).toEqual(history);
    expect(analysis.document()).toBe(document);
    expect(await file.text()).toBe(text);
  });
});
