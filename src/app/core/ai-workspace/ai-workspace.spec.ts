import { createHash, webcrypto } from 'node:crypto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectAnalysis } from '../analysis/analysis-import';
import { AnalysisStore } from '../analysis/analysis-store';
import { artifactIdentity } from '../evidence-package/evidence-selection';
import { EvidencePackageStore } from '../evidence-package/evidence-package-store';
import { emptyScope } from '../evidence-package/feature-scope';
import { buildEvidencePackage } from '../evidence-package/package-export';
import { ModelStore } from '../model/model-store';
import { AiWorkspaceStore } from './ai-workspace-store';
import { importEvidencePackage, verifyPackageSource } from './evidence-package-input';
import { buildGenerationRequest, generationTask } from './model-generation-request';

const original = '\ufeff  <report>\r\n\tline two\nthird line\rlast line\n';
const featureScope = {
  ...emptyScope,
  identifier: 'sample',
  name: 'Example feature',
  objective: 'Review the migration scope',
  sourceTechnology: 'Source',
  targetTechnology: 'Target',
  included: ['First part'],
  excluded: ['Out of scope'],
  mocked: ['Remote dependency'],
  limitations: ['Sample only'],
  openQuestions: ['What is the expected fallback?'],
  developerNotes: ['Keep the original wording.'],
};

async function fixture() {
  const blob = new Blob([original]);
  const report = await inspectAnalysis(
    { name: 'report.txt', size: blob.size, lastModified: 0 },
    await blob.arrayBuffer(),
  );
  const baseline = artifactIdentity(report);
  const items = [
    [1, 3],
    [2, 2],
    [4, 5],
  ].map(([startLine, endLine], i) => ({
    id: 'selection-' + i,
    label: 'Selection ' + i,
    reason: 'Reason ' + i,
    locator: {
      filename: baseline.filename,
      sha256: baseline.sha256,
      startLine: startLine!,
      endLine: endLine!,
    },
  }));
  const built = buildEvidencePackage(featureScope, items, baseline, report)!;
  const text = await built.blob.text();
  const file = new File([built.blob], built.filename);
  return { file, text, report, items };
}

function fileFrom(data: unknown, name = 'replacement.json'): File {
  return new File([JSON.stringify(data)], name);
}

interface MutablePackageFixture {
  formatVersion: string;
  featureScope: { objective?: string };
  baselineArtifact: { sha256: string };
  evidenceSelections: { id: string; locator: { startLine: number }; reason: string }[];
  content: { text: string }[];
  selectionMappings: { contentId: string; startLineInContent: number }[];
}

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('evidence package import for model generation', () => {
  it('preserves the complete MVP 08 artifact, overlapping IDs, original text and byte identity', async () => {
    const { file, text, items } = await fixture();
    const bytes = new File(['\ufeff', '  ', file], file.name);
    const result = await importEvidencePackage(bytes, bytes.name);
    if (!('snapshot' in result)) throw new Error(result.error);
    const { snapshot } = result;
    expect(snapshot.data).toEqual(JSON.parse(text));
    expect(snapshot.data.featureScope).toEqual(featureScope);
    expect(snapshot.data.evidenceSelections).toEqual(items);
    expect(snapshot.data.content).toHaveLength(1);
    expect(snapshot.data.content[0]?.text).toBe(original);
    expect(snapshot.uniqueLines).toBe(5);
    expect(snapshot.warnings[0]).toContain('Overlapping selections');
    expect(snapshot.sha256).toBe(
      createHash('sha256')
        .update(Buffer.from(await bytes.arrayBuffer()))
        .digest('hex'),
    );
    expect(snapshot.byteSize).toBe(bytes.size);
    expect(Object.isFrozen(snapshot.data.featureScope.developerNotes)).toBe(true);
    expect(Object.isFrozen(snapshot.data.evidenceSelections[0]?.locator)).toBe(true);
  });

  const invalidPackages: [string, (value: MutablePackageFixture) => void, RegExp][] = [
    ['unsupported version', (p) => (p.formatVersion = '0.2'), /unsupported.*version/i],
    ['missing scope', (p) => delete p.featureScope.objective, /feature scope/i],
    ['invalid baseline digest', (p) => (p.baselineArtifact.sha256 = '123'), /baseline artifact/i],
    ['no selections', (p) => (p.evidenceSelections = []), /at least one/i],
    [
      'duplicate evidence IDs',
      (p) => (p.evidenceSelections[1]!.id = p.evidenceSelections[0]!.id),
      /duplicate evidence ID/i,
    ],
    [
      'invalid evidence locator',
      (p) => (p.evidenceSelections[0]!.locator.startLine = 0),
      /original locator/i,
    ],
    ['missing selection reason', (p) => (p.evidenceSelections[0]!.reason = ' '), /reason/i],
    ['invalid line count', (p) => (p.content[0]!.text = 'one'), /line count/i],
    ['duplicate content ID', (p) => p.content.push(p.content[0]!), /duplicate content block ID/i],
    ['missing mapping', (p) => p.selectionMappings.pop(), /no mapping/i],
    ['dangling mapping', (p) => (p.selectionMappings[0]!.contentId = 'absent'), /dangling/i],
    [
      'contradictory mapping',
      (p) => (p.selectionMappings[0]!.startLineInContent = 2),
      /disagrees/i,
    ],
    [
      'unselected content',
      (p) => {
        p.evidenceSelections.pop();
        p.selectionMappings.pop();
      },
      /outside the selected ranges/i,
    ],
  ];

  it.each(invalidPackages)(
    'rejects %s even with the exported validation summary',
    async (_, mutate, message) => {
      const { text } = await fixture();
      const parsed = JSON.parse(text);
      mutate(parsed);
      const file = fileFrom(parsed);
      expect(await importEvidencePackage(file, file.name)).toEqual({
        error: expect.stringMatching(message),
      });
    },
  );

  it('rejects malformed JSON, duplicate properties and invalid UTF-8', async () => {
    for (const [body, message] of [
      ['{ broken', /valid JSON/],
      ['{"key":1,"key":2}', /duplicate JSON property/],
      [new Uint8Array([0xff]), /UTF-8/],
    ] as const) {
      expect(await importEvidencePackage(new Blob([body]), 'bad.json')).toEqual({
        error: expect.stringMatching(message),
      });
    }
  });

  it('checks original content only after the open report matches the declared identity', async () => {
    const { file, report, text } = await fixture();
    const valid = await importEvidencePackage(file, file.name);
    if (!('snapshot' in valid)) throw new Error(valid.error);
    expect(verifyPackageSource(valid.snapshot, null)).toBe('unavailable');
    expect(verifyPackageSource(valid.snapshot, { ...report, sha256: 'x'.repeat(64) })).toBe(
      'different-report',
    );
    expect(
      verifyPackageSource(valid.snapshot, {
        ...report,
        file: { ...report.file, size: report.file.size + 1 },
      }),
    ).toBe('different-report');
    expect(verifyPackageSource(valid.snapshot, report)).toBe('verified');

    const changed = JSON.parse(text);
    changed.content[0].text = original.replace('third', 'other');
    const changedFile = fileFrom(changed);
    const altered = await importEvidencePackage(changedFile, changedFile.name);
    if (!('snapshot' in altered)) throw new Error(altered.error);
    expect(verifyPackageSource(altered.snapshot, report)).toBe('content-mismatch');
  });
});

describe('AI Workspace request preparation and approval', () => {
  let store: AiWorkspaceStore;
  let analysis: AnalysisStore;
  let model: ModelStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(AiWorkspaceStore);
    analysis = TestBed.inject(AnalysisStore);
    model = TestBed.inject(ModelStore);
  });

  it('prepares and exports the exact approved standalone context without a model or report', async () => {
    const { file, text } = await fixture();
    expect(model.model()).toBeNull();
    expect(analysis.document()).toBeNull();
    expect(await store.importFile(file)).toBe(true);
    expect(store.verification()).toBe('unavailable');
    store.setAdditionalInstructions('Retain trade-offs.');
    expect(await store.prepare()).toBe(true);
    const preview = store.preview()!;
    expect(preview.instructions).toContain('Never fabricate');
    expect(preview.instructions).toContain('Retain trade-offs.');
    expect(await store.prepare()).toBe(true);
    expect(store.preview()).toBe(preview);
    expect(store.exportApproved()).toBeNull();

    expect(store.approve(true)).toBe(true);
    const exported = store.exportApproved()!;
    expect(exported).toBe(preview);
    expect(exported.filename).toBe('sample.model-generation-request.v0.1.json');
    expect(await exported.blob.text()).toBe(preview.json);
    expect(exported.blob.size).toBe(new TextEncoder().encode(preview.json).byteLength);
    expect(JSON.parse(preview.json)).toMatchObject({
      requestType: 'jframework-model-generation-request',
      formatVersion: '0.1',
      requestId: preview.requestId,
      taskType: generationTask.type,
      taskObjective: generationTask.objective,
      instructionTemplateVersion: '0.1',
      modelGenerationProfileVersion: '0.1',
      sourceEvidencePackage: {
        filename: file.name,
        byteSize: file.size,
        originalBytesSha256: store.snapshot()!.sha256,
      },
      configuration: {
        taskType: generationTask.type,
        additionalInstructions: 'Retain trade-offs.',
      },
      jframeworkPrinciples: expect.arrayContaining([
        'Functional Verifiability',
        'AI Provider Independence',
      ]),
      instructions: preview.instructions,
      modelGenerationProfile: { version: '0.1' },
      responseContract: { formatVersion: '0.1', fields: { candidateModel: expect.any(String) } },
      limitations: expect.any(Array),
    });
    expect(JSON.parse(preview.json).evidencePackage).toEqual(JSON.parse(text));
    expect(model.model()).toBeNull();
    expect(analysis.document()).toBeNull();
  });

  it('generates stable instructions and identity, with exact whitespace included in configuration', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    const input = store.snapshot()!;
    const config = store.configuration();
    const [a, b, changed] = await Promise.all([
      buildGenerationRequest(input, config),
      buildGenerationRequest(input, { ...config }),
      buildGenerationRequest(input, { ...config, additionalInstructions: ' ' }),
    ]);
    expect(a.instructions).toBe(b.instructions);
    expect(a.requestId).toBe(b.requestId);
    expect(a.json).toBe(b.json);
    expect(changed.requestId).not.toBe(a.requestId);
  });

  it('invalidates preview and approval synchronously on edits, replacements and close', async () => {
    const { file } = await fixture();
    await store.importFile(file);
    await store.prepare();
    store.approve(true);
    store.setAdditionalInstructions('Updated.');
    expect(store.preview()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    await store.prepare();
    store.approve(true);

    const replacement = store.importFile(new File(['bad'], 'bad.json'));
    expect(store.approved()).toBe(false);
    expect(store.preview()).toBeNull();
    expect(await replacement).toBe(false);
    expect(store.snapshot()).toBeNull();

    await store.importFile(file);
    await store.prepare();
    store.approve(true);
    store.close();
    expect(store.exportApproved()).toBeNull();
    expect(store.input().kind).toBe('empty');
  });

  it('discards preparation or loading results that finish after the input or configuration changed', async () => {
    const { file } = await fixture();
    const loading = store.importFile(file);
    store.close();
    expect(await loading).toBe(false);
    await store.importFile(file);
    const preparing = store.prepare();
    store.setAdditionalInstructions('Changed');
    expect(await preparing).toBe(false);
    expect(store.preview()).toBeNull();
  });

  it('blocks preparation and export if the matching report contradicts the supplied text', async () => {
    const { text } = await fixture();
    const changed = JSON.parse(text);
    changed.content[0].text = original.replace('third', 'other');
    await store.importFile(fileFrom(changed));
    await store.prepare();
    store.approve(true);
    expect(store.exportApproved()).toBeTruthy();

    await analysis.importFile(new File([original], 'report.txt'));
    expect(store.verification()).toBe('content-mismatch');
    expect(store.preview()).toBeNull();
    expect(store.exportApproved()).toBeNull();
    expect(await store.prepare()).toBe(false);
  });

  it('uses only an approved session export and leaves both existing stores untouched', async () => {
    await analysis.importFile(new File([original], 'report.txt'));
    await model.importFile(new File(['{"metadata":{"feature":"Example"}}'], 'model.json'));
    const originalModel = model.model();
    const originalReport = analysis.document();
    expect(originalModel).toBeTruthy();
    expect(originalReport).toBeTruthy();
    const packages = TestBed.inject(EvidencePackageStore);
    packages.setField('identifier', 'sample');
    packages.setField('name', 'Example');
    packages.setField('objective', 'Review');
    const added = packages.add({ start: 1, end: 2 });
    if ('error' in added) throw new Error(added.error);
    packages.editSelection(added.id, { reason: 'Check the source lines.' });
    expect(packages.prepare()).toBe(true);
    expect(await store.importApprovedPackage()).toBe(false);
    packages.approve(true);
    expect(await store.importApprovedPackage()).toBe(true);
    expect(store.verification()).toBe('verified');
    packages.remove(added.id);
    expect(store.snapshot()?.data.evidenceSelections[0]?.id).toBe(added.id);
    expect(await store.prepare()).toBe(true);
    store.approve(true);
    expect(store.exportApproved()).toBeTruthy();
    expect(model.model()).toBe(originalModel);
    expect(analysis.document()).toBe(originalReport);
  });
});
