import { webcrypto } from 'node:crypto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evidenceText } from '../analysis/analysis-document';
import { AnalysisStore } from '../analysis/analysis-store';
import { ModelStore } from '../model/model-store';
import { EvidencePackageStore } from './evidence-package-store';
import { validatePackage } from './package-export';

const report =
  '\uFEFFSolution: Fixture\r\nProjects: 1\nProject: Demo\r\n  Namespace: Samples\n' +
  '    Class: Parent\r\n      Symbol ID: explicit-parent\r\n      Method: Example\n        Control Flow Graph:\r\n' +
  '          Flow evidence\n    Class: Unselected\r\n      private-marker\r\n';

describe('Feature Evidence Package Store', () => {
  let analysis: AnalysisStore;
  let models: ModelStore;
  let packages: EvidencePackageStore;
  const selection = (start: number, end: number) => {
    const result = packages.add({ start, end });
    if ('error' in result) throw new Error(result.error);
    return result.id;
  };
  function completeScope() {
    packages.setField('identifier', 'sample.feature');
    packages.setField('name', 'Sample feature');
    packages.setField('objective', 'Review the explicitly selected facts.');
  }

  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    TestBed.configureTestingModule({});
    packages = TestBed.inject(EvidencePackageStore);
    analysis = TestBed.inject(AnalysisStore);
    models = TestBed.inject(ModelStore);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates and edits an empty scope without either artifact or model', () => {
    expect(models.model()).toBeNull();
    expect(packages.scope().identifier).toBe('');
    completeScope();
    packages.appendEntry('included');
    packages.setEntry('included', 0, 'First decision');
    packages.appendEntry('included');
    packages.setEntry('included', 1, 'Second decision');
    packages.removeEntry('included', 0);
    expect(packages.scope().included).toEqual(['Second decision']);
    expect(models.model()).toBeNull();
  });

  it('initializes supported empty values only after an explicit action and preserves the model', async () => {
    const original =
      '{"metadata":{"feature":"Sample","sourceTechnology":"Example","targetTechnology":{"client":"UI"}},"featureScope":{"included":["Existing choice"],"excluded":["Outside"],"mock":["Stub"],"pending":["Do not infer"]}}';
    await models.importFile(new File([original], 'synthetic.json'));
    packages.setField('name', 'Manual title');
    expect(packages.scope().included).toEqual([]);
    expect(packages.fillFromModel()).toBe(true);
    expect(packages.scope()).toMatchObject({
      name: 'Manual title',
      sourceTechnology: 'Example',
      targetTechnology: '{"client":"UI"}',
      included: ['Existing choice'],
      excluded: ['Outside'],
      mocked: ['Stub'],
      openQuestions: [],
    });
    expect(models.model()?.text).toBe(original);
  });

  it('captures structural and explicit ranges with stable identifiers and precise locators', async () => {
    await analysis.importFile(new File([report], 'synthetic.txt'));
    const artifact = analysis.document()!;
    const parent = artifact.sections.find((section) => section.heading.includes('Class: Parent'))!;
    const id = selection(parent.start, parent.end);
    expect(id).toBe('E-001');
    expect(packages.selections()[0]).toMatchObject({
      id,
      label: 'Class: Parent',
      category: 'Type',
      symbolId: 'explicit-parent',
      locator: { filename: 'synthetic.txt', sha256: artifact.sha256, startLine: 5, endLine: 9 },
    });
    const direct = selection(6, 6);
    expect(direct).toBe('E-002');
    expect(packages.selections()[1]?.locator.startLine).toBe(6);
    expect(packages.add({ start: 0, end: 2 })).toHaveProperty('error');
    expect(packages.add({ start: 6, end: 100 })).toHaveProperty('error');
    packages.remove(id);
    expect(selection(8, 8)).toBe('E-003');
    expect(packages.selections().map((item) => item.id)).toEqual(['E-002', 'E-003']);
  });

  it('detects identical, contained and partial overlaps with a deterministic union and mapping', async () => {
    await analysis.importFile(new File([report], 'synthetic.txt'));
    selection(2, 6);
    selection(4, 8);
    selection(3, 4);
    selection(2, 6);
    const plan = packages.plan();
    expect(plan.totalLineOccurrences).toBe(17);
    expect(plan.uniqueLines).toBe(7);
    expect(plan.overlapLines).toBe(5);
    expect(plan.duplicateOccurrences).toBe(10);
    expect(plan.blocks).toEqual([{ id: 'C-1', start: 2, end: 8 }]);
    expect(new Set(plan.overlaps.map((pair) => pair.kind))).toEqual(
      new Set(['identical', 'contained', 'partial']),
    );
    expect(plan.mappings.find((item) => item.evidenceId === 'E-003')).toEqual({
      evidenceId: 'E-003',
      contentId: 'C-1',
      startLineInContent: 2,
      endLineInContent: 3,
    });
    const findings = validatePackage(
      packages.scope(),
      [packages.selections()[0]!, packages.selections()[0]!],
      packages.artifact(),
      analysis.document(),
    );
    expect(findings).toContainEqual(
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('unique') }),
    );
  });

  it('preserves locators after a mismatch or close and requires review again after reopening', async () => {
    completeScope();
    await analysis.importFile(new File([report], 'synthetic.txt'));
    const id = selection(1, 2);
    packages.editSelection(id, { reason: 'Opening report context' });
    expect(packages.prepare()).toBe(true);
    expect(packages.approve(true)).toBe(true);
    const locator = packages.selections()[0]!.locator;
    await analysis.importFile(new File(['Different artifact\n'], 'synthetic.txt'));
    expect(packages.sourceAvailable()).toBe(false);
    expect(packages.findings()).toContainEqual(
      expect.objectContaining({
        severity: 'error',
        message: expect.stringContaining('incompatible'),
      }),
    );
    expect(packages.add({ start: 1, end: 1 })).toHaveProperty('error');
    expect(packages.exportApproved()).toBeNull();
    analysis.close();
    expect(packages.findings()).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining('unavailable') }),
    );
    await analysis.importFile(new File([report], 'renamed-report.txt'));
    expect(packages.sourceAvailable()).toBe(true);
    expect(packages.selections()[0]!.locator).toBe(locator);
    expect(packages.exportApproved()).toBeNull();
    packages.remove(id);
    expect(packages.artifact()).toBeNull();
  });

  it('blocks incomplete packages, empty content and export without approval', async () => {
    await analysis.importFile(new File([report], 'synthetic.txt'));
    const emptyLine = analysis.document()!.lineStarts.length;
    const id = selection(emptyLine, emptyLine);
    expect(packages.findings()).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining('no original text') }),
    );
    expect(packages.findings()).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining('reason') }),
    );
    expect(packages.prepare()).toBe(false);
    expect(packages.approve(true)).toBe(false);
    expect(packages.exportApproved()).toBeNull();
    packages.remove(id);
    expect(packages.findings()).toContainEqual(
      expect.objectContaining({ message: 'Select at least one evidence range.' }),
    );
  });

  it('reports exact IDs and the closest enclosing range only for the compatible artifact', async () => {
    await analysis.importFile(new File([report], 'synthetic.txt'));
    const broad = selection(1, 9);
    const narrow = selection(2, 6);
    const duplicate = selection(2, 6);
    expect(packages.selectionCoverage({ start: 2, end: 6 })).toEqual({
      kind: 'exact',
      ids: [narrow, duplicate],
    });
    expect(packages.selectionCoverage({ start: 3, end: 4 })).toEqual({
      kind: 'covered',
      id: narrow,
    });
    packages.remove(narrow);
    expect(packages.selectionCoverage({ start: 2, end: 6 })).toEqual({
      kind: 'exact',
      ids: [duplicate],
    });
    packages.remove(duplicate);
    expect(packages.selectionCoverage({ start: 2, end: 6 })).toEqual({
      kind: 'covered',
      id: broad,
    });
    expect(packages.selectionCoverage({ start: 9, end: 10 })).toEqual({ kind: 'partial' });
    await analysis.importFile(new File([report.replace('Fixture', 'Changed')], 'synthetic.txt'));
    expect(packages.selectionCoverage({ start: 1, end: 9 })).toEqual({ kind: 'none' });
    expect(packages.selections()).toHaveLength(1);
    await analysis.importFile(new File([report], 'renamed.txt'));
    expect(packages.selectionCoverage({ start: 1, end: 9 })).toEqual({
      kind: 'exact',
      ids: [broad],
    });
  });

  it('exports only the approved union with unchanged original text and per-selection reasons', async () => {
    const model = '{"metadata":{"feature":"Keep original"}}';
    await models.importFile(new File([model], 'synthetic.json'));
    await analysis.importFile(new File([report], 'synthetic.txt'));
    completeScope();
    packages.appendEntry('developerNotes');
    packages.setEntry('developerNotes', 0, 'Retain the original context.');
    packages.appendEntry('openQuestions');
    packages.setEntry('openQuestions', 0, 'What additional evidence is needed?');
    for (const [start, end, reason] of [
      [1, 3, 'Header'],
      [2, 4, 'Project context'],
      [7, 9, 'Method facts'],
    ] as const) {
      packages.editSelection(selection(start, end), { reason });
    }
    expect(packages.prepare()).toBe(true);
    expect(packages.exportApproved()).toBeNull();
    expect(packages.approve(true)).toBe(true);
    const result = packages.exportApproved()!;
    expect(result.filename).toBe('sample.feature.evidence-package.v0.1.json');
    expect(result.blob.size).toBe(packages.preview()?.bytes);
    const text = await result.blob.text();
    const exported = JSON.parse(text);
    expect(exported.packageType).toBe('jframework-feature-evidence');
    expect(exported.baselineArtifact.sha256).toBe(analysis.document()!.sha256);
    expect(exported.content.map((block: { text: string }) => block.text)).toEqual([
      evidenceText(analysis.document()!, { start: 1, end: 4 }),
      evidenceText(analysis.document()!, { start: 7, end: 9 }),
    ]);
    expect(exported.evidenceSelections.map((item: { reason: string }) => item.reason)).toEqual([
      'Header',
      'Project context',
      'Method facts',
    ]);
    expect(exported.selectionMappings).toHaveLength(3);
    expect(exported.featureScope.openQuestions).toHaveLength(1);
    expect(exported.featureScope.developerNotes).toHaveLength(1);
    expect(text).not.toContain('private-marker');
    expect(text).not.toContain('explicit-parent');
    expect(analysis.document()?.text).toBe(report);
    expect(models.model()?.text).toBe(model);

    packages.editSelection('E-001', { reason: 'New wording' });
    expect(packages.approved()).toBe(false);
    expect(packages.exportApproved()).toBeNull();
    expect(packages.prepare()).toBe(true);
    packages.approve(true);
    packages.setField('objective', 'Updated objective');
    expect(packages.exportApproved()).toBeNull();
  });
});
