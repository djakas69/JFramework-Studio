import { createHash, webcrypto } from 'node:crypto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectModel } from '../model/model-import';
import { evidenceLocator, evidenceText, lineText } from './analysis-document';
import { inspectAnalysis } from './analysis-import';
import { searchAnalysis, searchLimit } from './analysis-search';
import { AnalysisStore } from './analysis-store';
import { declaredEvidence, evidenceStatus, verifyBaseline } from './baseline-evidence';

const report =
  '\uFEFFMSBuild version: synthetic\r\nSolution: Fixture\r\nProjects: 1\r\nProject: Demo\n' +
  '  Namespace: Examples\r    Class: Sample\r\n      Method: Run\r\n        Calls method: Test\r\n' +
  '          Method Source Extraction:\r\n            --- SOURCE BEGIN ---\r\nProject: inert fixture text\r\n' +
  '            --- SOURCE END ---\r\n        Control Flow Graph:\r\n        Data Flow Analysis:\r\n' +
  'Unclassified: <img src=x>\r\n';

function encode(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(text = report) {
  const bytes = encode(text);
  return inspectAnalysis({ name: 'synthetic.txt', size: bytes.byteLength, lastModified: 1 }, bytes);
}

function fixtureModel(metadata: object, records: unknown[] = []) {
  const result = inspectModel(
    { name: 'model.json', size: 0, lastModified: 0 },
    JSON.stringify({ metadata, records }),
  );
  if (!('model' in result)) throw new Error('Synthetic model should parse');
  return result.model;
}

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('Analysis artifact and evidence', () => {
  it('imports strict UTF-8 and hashes original byte content including BOM and line endings', async () => {
    const document = await documentOf();
    expect(document.text).toBe(report);
    expect(document.file.name).toBe('synthetic.txt');
    expect(document.sha256).toBe(
      createHash('sha256')
        .update(new Uint8Array(encode(report)))
        .digest('hex'),
    );
    expect(document.sha256).not.toBe((await documentOf(report.replaceAll('\r\n', '\n'))).sha256);
  });

  it('indexes one-based mixed line endings, retaining BOM and trailing blank line', async () => {
    const document = await documentOf('\uFEFFOne\r\nTwo\nThree\rFour\n');
    expect(Array.from(document.lineStarts)).toEqual([0, 6, 10, 16, 21]);
    expect(lineText(document.text, document.lineStarts, 1)).toBe('\uFEFFOne');
    expect(lineText(document.text, document.lineStarts, 5)).toBe('');
    expect(evidenceText(document, { start: 2, end: 4 })).toBe('Two\nThree\rFour\n');
    expect(evidenceText(document, { start: 0, end: 3 })).toBeNull();
    expect(evidenceLocator(document, { start: 2, end: 6 })).toBeNull();
    expect(evidenceLocator(document, { start: 2, end: 4 })).toEqual({
      filename: 'synthetic.txt',
      sha256: document.sha256,
      startLine: 2,
      endLine: 4,
    });
  });

  it('recognizes report hierarchy and ignores heading-like text inside a method extraction', async () => {
    const document = await documentOf();
    expect(document.format).toBe('roslyn-text');
    expect(document.sections.map(({ kind, start, parent }) => [kind, start, parent])).toEqual([
      ['Solution', 2, null],
      ['Project', 4, 0],
      ['Namespace', 5, 1],
      ['Type', 6, 2],
      ['Method', 7, 3],
      ['Method call', 8, 4],
      ['Method source extraction', 9, 4],
      ['Control Flow Graph', 13, 4],
      ['Data Flow Analysis', 14, 4],
    ]);
    expect(document.sections[6]?.end).toBe(12);
    expect(evidenceText(document, { start: 15, end: 15 })).toBe('Unclassified: <img src=x>\r\n');
    const unknown = await documentOf('<script>synthetic</script>\r\n');
    expect(unknown.format).toBe('unclassified');
    expect(unknown.sections).toEqual([]);
    expect(unknown.text).toBe('<script>synthetic</script>\r\n');
  });

  it('searches literal text by case with exact line offsets', async () => {
    const document = await documentOf('Foo [A]\nfoo [a]\nUnrelated.\n');
    expect((await searchAnalysis(document, '[A]', false))?.hits).toEqual([
      { line: 1, offset: 4, length: 3 },
      { line: 2, offset: 4, length: 3 },
    ]);
    expect((await searchAnalysis(document, 'Foo', true))?.hits).toEqual([
      { line: 1, offset: 0, length: 3 },
    ]);
    expect((await searchAnalysis(document, '.', false))?.hits).toEqual([
      { line: 3, offset: 9, length: 1 },
    ]);
  });

  it('recognizes project-level types without inventing a namespace', async () => {
    const document = await documentOf(
      'Solution: Example\nProjects: 1\nProject: Demo\n' +
        '  Analyzer config documents: 0\n    Class: Global\n      Method: Run\n',
    );
    expect(document.sections.map(({ kind, parent }) => [kind, parent])).toEqual([
      ['Solution', null],
      ['Project', 0],
      ['Analyzer config documents', 1],
      ['Type', 1],
      ['Method', 3],
    ]);
  });

  it('bounds search results on a generated large artifact and supports a cancelled search', async () => {
    const document = await documentOf('synthetic row\r\n'.repeat(100_000));
    expect(document.lineStarts.length).toBe(100_001);
    const search = await searchAnalysis(document, 'row', true);
    expect(search?.hits).toHaveLength(searchLimit);
    expect(search?.truncated).toBe(true);
    expect(await searchAnalysis(document, 'missing', false, () => true)).toBeNull();
  });

  it('requires a checksum match independently of the filename', async () => {
    const document = await documentOf();
    const baseline = {
      id: 'baseline',
      filename: document.file.name,
      sha256: document.sha256.toUpperCase(),
    };
    expect(verifyBaseline(fixtureModel({ baseline }), document)).toMatchObject({
      state: 'match',
      filenameMatch: true,
    });
    expect(
      verifyBaseline(
        fixtureModel({ baseline: { ...baseline, filename: 'renamed.txt' } }),
        document,
      ),
    ).toMatchObject({ state: 'match', filenameMatch: false });
    expect(
      verifyBaseline(fixtureModel({ baseline: { ...baseline, sha256: '0'.repeat(64) } }), document),
    ).toMatchObject({ state: 'mismatch', filenameMatch: true });
    expect(verifyBaseline(fixtureModel({}), document).state).toBe('missing-checksum');
    expect(verifyBaseline(null, document).state).toBe('no-model');
    expect(verifyBaseline(fixtureModel({ baseline }), null).state).toBe('no-analysis');
  });

  it('navigates only compatible declared evidence and rejects invalid or out-of-range locators', async () => {
    const document = await documentOf();
    const baseline = { id: 'baseline', filename: document.file.name, sha256: document.sha256 };
    const model = fixtureModel({ baseline }, [
      { evidence: { artifact: 'baseline', lines: [3, 5] } },
      { evidence: { artifact: 'baseline', lines: [7, 2] } },
      { evidence: { artifact: 'baseline', lines: [2, 9900] } },
      { evidence: { artifact: 'external', lines: [3, 5] } },
      { evidence: { artifact: 'baseline', lines: ['3', 5] } },
      { description: 'baseline [3, 5]' },
    ]);
    const locators = declaredEvidence(model.root, '$');
    expect(locators).toHaveLength(5);
    expect(locators[0]?.path).toBe('$["records"][0]["evidence"]');
    const verification = verifyBaseline(model, document);
    expect(
      locators.map((locator) => evidenceStatus(locator, verification, document).navigable),
    ).toEqual([true, false, false, false, false]);
    expect(evidenceStatus(locators[2]!, verification, document).message).toContain('outside');
  });
});

describe('Analysis store lifecycle', () => {
  it('accepts a report, preserves it on failures and replaces or closes it explicitly', async () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(AnalysisStore);
    expect(await store.importFile(new File([report], 'synthetic.txt'))).toBe(true);
    const prior = store.document();
    const revision = store.revision();
    expect(await store.importFile(new File([], 'empty.txt'))).toBe(false);
    expect(store.status()).toMatchObject({
      kind: 'failed',
      error: expect.stringContaining('no text'),
    });
    expect(await store.importFile(new File([Uint8Array.of(0xff, 0xfe, 0)], 'invalid.txt'))).toBe(
      false,
    );
    expect(store.status()).toMatchObject({
      kind: 'failed',
      error: expect.stringContaining('not valid UTF-8'),
    });
    expect(store.document()).toBe(prior);
    expect(store.revision()).toBe(revision);
    expect(await store.importFile(new File(['replacement'], 'replacement.txt'))).toBe(true);
    expect(store.document()?.text).toBe('replacement');
    expect(store.revision()).toBe(revision + 1);
    store.close();
    expect(store.document()).toBeNull();
    expect(store.status().kind).toBe('idle');
  });

  it('cancels a pending replacement and discards late results', async () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(AnalysisStore);
    await store.importFile(new File([report], 'synthetic.txt'));
    const prior = store.document();
    const file = new File([], 'pending.txt');
    let finish!: (bytes: ArrayBuffer) => void;
    Object.defineProperty(file, 'arrayBuffer', {
      value: () =>
        new Promise<ArrayBuffer>((resolve) => {
          finish = resolve;
        }),
    });
    const pending = store.importFile(file);
    expect(store.status()).toMatchObject({ kind: 'reading', phase: 'Reading bytes' });
    store.cancelImport();
    finish(encode('late'));
    expect(await pending).toBe(false);
    expect(store.document()).toBe(prior);
    expect(store.status().kind).toBe('ready');
  });
});
