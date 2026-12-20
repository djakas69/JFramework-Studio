import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ModelStore } from '../../../core/model/model-store';
import { SemanticModel } from '../../../core/model/semantic-model';
import { emptyDraft, prepareDocument, type EditDraft } from './candidate-document';
import { validateCandidate } from './candidate-validation';
import { ModelTransactions } from './model-transactions';

const fixture =
  '\uFEFF{\r\n  "metadata":{"modelVersion":"fixture"},\r\n  "developerIntent":{"proposals":[\r\n' +
  '  {"id":"A","name":"Earlier","name":"Original","enabled":true,"qty":2,"flag":null,"status":"draft","evidence":"keep"},\r\n' +
  '  {"id":"SRC","relatedIntent":"A","exceptionTo":"A","description":"A"},\r\n' +
  '  {"id":"FREE","name":"Remove me"},{"id":"WARN","relatedIntent":"MISSING"}]},\r\n' +
  '  "legacyModel":{"developerIntent":{"proposals":[{"originalId":"A","name":"Historical"}]}},\r\n' +
  '  "extension":{"value":9007199254740993,"repeat":1,"repeat":2}\r\n}\r\n';

describe('Controlled model transactions', () => {
  let store: ModelStore;
  let semantic: SemanticModel;
  let transactions: ModelTransactions;
  const element = (id: string, context = 'current') =>
    semantic.index()!.elements.find((item) => item.identifier === id && item.context === context)!;
  const makeDraft = (id: string, draft: Partial<EditDraft> = {}): EditDraft => ({
    ...emptyDraft,
    elementOffset: element(id).identityOffset,
    reason: 'Synthetic review',
    ...draft,
  });

  async function load(text = fixture, name = 'synthetic.json') {
    expect(await store.importFile(new File([text], name))).toBe(true);
  }

  function validate(draft: EditDraft) {
    expect(transactions.prepare(draft)).toBeNull();
    expect(transactions.analyze()).toBe(true);
    expect(transactions.preview()).toBe(true);
    return transactions.validate();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(ModelStore);
    semantic = TestBed.inject(SemanticModel);
    transactions = TestBed.inject(ModelTransactions);
    await load();
  });

  it.each([
    ['"Original"', '"Reviewed"'],
    ['true', 'false'],
    ['2', '3'],
  ])(
    'commits scalar %s and keeps all unrelated bytes, duplicate keys and unknown fields',
    (previous, next) => {
      const propertyOffset = fixture.indexOf(previous, fixture.indexOf('"id":"A"')) - 1;
      const draft = makeDraft('A', { propertyOffset, value: next });
      expect(validate(draft)).toBe(true);
      expect(transactions.transaction()?.validation?.findings).toContainEqual(
        expect.objectContaining({
          severity: 'warning',
          message: 'Existing unresolved reference.',
        }),
      );
      expect(transactions.commit()).toBe(false);
      expect(store.model()?.text).toBe(fixture);
      expect(transactions.approve(true)).toBe(true);
      expect(transactions.commit()).toBe(true);
      expect(store.model()?.text).toBe(fixture.replace(previous, next));
      expect(store.original()?.text).toBe(fixture);
      expect(store.activeId()).toBe(2);
      expect(store.history()[1]).toMatchObject({
        id: 2,
        parent: 1,
        change: {
          operation: 'modify-property',
          reason: draft.reason,
          locations: expect.any(Array),
        },
      });
    },
  );

  it('rejects invalid JSON, type changes, no-op null changes, identity and protected fields', () => {
    const offset = (token: string) => fixture.indexOf(token, fixture.indexOf('"id":"A"')) - 1;
    const draft = makeDraft('A');
    expect(
      transactions.prepare({ ...draft, propertyOffset: offset('"Original"'), value: 'garbage' }),
    ).toMatch(/valid JSON/);
    expect(
      transactions.prepare({ ...draft, propertyOffset: offset('"Original"'), value: '42' }),
    ).toMatch(/preserves/);
    expect(
      transactions.prepare({ ...draft, propertyOffset: offset('null'), value: 'null' }),
    ).toMatch(/changes/);
    expect(
      transactions.prepare({
        ...draft,
        propertyOffset: element('A').identityOffset,
        value: '"OTHER"',
      }),
    ).toMatch(/scalar property/);
    expect(
      transactions.prepare({ ...draft, propertyOffset: offset('"keep"'), value: '"OTHER"' }),
    ).toMatch(/protected/);
    expect(
      transactions.prepare({ ...draft, propertyOffset: offset('"draft"'), value: '"approved"' }),
    ).toMatch(/protected/);
  });

  it('blocks a rename with missing updates and rejects conflicting identifiers', () => {
    expect(validate(makeDraft('A', { operation: 'rename', value: 'NEXT' }))).toBe(false);
    expect(
      transactions
        .transaction()
        ?.validation?.findings.filter((issue) => issue.message === 'Newly unresolved reference.'),
    ).toHaveLength(2);
    expect(transactions.approve(true)).toBe(false);
    expect(transactions.commit()).toBe(false);
    expect(
      validate(makeDraft('A', { operation: 'rename', value: 'SRC', updateReferences: true })),
    ).toBe(false);
    expect(transactions.transaction()?.validation?.findings).toContainEqual(
      expect.objectContaining({
        severity: 'error',
        message: 'Identifier conflict introduced in the same scope.',
      }),
    );
    expect(store.history()).toHaveLength(1);
    expect(store.model()?.text).toBe(fixture);
  });

  it('allows an explicit null replacement while blocking containers', () => {
    const propertyOffset = fixture.indexOf('"Original"') - 1;
    const draft = makeDraft('A', { propertyOffset, value: 'null', allowTypeChange: true });
    expect(transactions.prepare({ ...draft, value: '[]' })).toMatch(/JSON string, number/);
    expect(validate(draft)).toBe(true);
    expect(transactions.transaction()?.document.locations[0]?.after).toBe('null');
  });

  it('renames and updates exactly the uniquely bound references, then rebuilds derived indexes', () => {
    const originalIndex = semantic.index();
    expect(
      validate(makeDraft('A', { operation: 'rename', value: 'NEXT', updateReferences: true })),
    ).toBe(true);
    expect(transactions.transaction()?.document.locations.map((location) => location.kind)).toEqual(
      ['identity', 'reference', 'reference'],
    );
    expect(transactions.approve(true)).toBe(true);
    expect(transactions.commit()).toBe(true);
    expect(semantic.index()).not.toBe(originalIndex);
    expect(element('A')).toBeUndefined();
    expect(semantic.index()?.incoming(element('NEXT'))).toHaveLength(2);
    expect(store.model()?.text).toContain('"description":"A"');
    expect(store.model()?.text).toContain('"originalId":"A"');
  });

  it('blocks a broken removal and removes an unreferenced eligible occurrence with its separator', () => {
    // Use an eligible record without evidence to exercise actual removal validation.
    const reference = makeDraft('SRC', { operation: 'remove' });
    expect(validate(reference)).toBe(true);
    expect(transactions.transaction()?.impact?.integrity.removedDeclarations).toBe(2);
    expect(validate(makeDraft('FREE', { operation: 'remove' }))).toBe(true);
    const candidate = transactions.transaction()?.validation?.candidate;
    expect(candidate?.text).toBe(fixture.replace('{"id":"FREE","name":"Remove me"},', ''));
    transactions.approve(true);
    expect(transactions.commit()).toBe(true);
    expect(element('FREE')).toBeUndefined();
  });

  it('blocks both unresolved and newly selected targets after removal', async () => {
    const original =
      '{"developerIntent":{"proposals":[{"id":"A"},{"id":"SRC","relatedIntent":"A"}]}}';
    await load(original);
    expect(validate(makeDraft('A', { operation: 'remove' }))).toBe(false);
    expect(transactions.transaction()?.validation?.findings[0]?.message).toBe(
      'Newly unresolved reference.',
    );
    await load(original.replace('{"id":"A"},', '{"id":"A"},{"id":"A"},'));
    expect(validate(makeDraft('A', { operation: 'remove' }))).toBe(false);
    expect(transactions.transaction()?.validation?.findings[0]?.message).toBe(
      'Reference would bind to a different target occurrence.',
    );
  });

  it('keeps historical elements and provenance-bearing subtrees protected', () => {
    expect(transactions.prepare(makeDraft('A', { operation: 'remove' }))).toMatch(/provenance/);
    expect(
      transactions.prepare(
        makeDraft('A', {
          operation: 'rename',
          value: 'NEW',
          elementOffset: element('A', 'historical').identityOffset,
        }),
      ),
    ).toMatch(/protected/);
  });

  it('validates actual candidate syntax and actual reference changes', () => {
    const model = store.model()!;
    const index = semantic.index()!;
    const plan = prepareDocument(
      model,
      index,
      makeDraft('SRC', {
        propertyOffset: fixture.indexOf('"A"', fixture.indexOf('"relatedIntent"')) - 1,
        value: '"NEW-MISSING"',
      }),
    );
    if ('error' in plan) throw new Error(plan.error);
    expect(validateCandidate(model, index, plan, plan.text + 'broken').passed).toBe(false);
    expect(
      validateCandidate(model, index, plan, plan.text.replace('"Historical"', '"Tampered"'))
        .findings[0]?.message,
    ).toMatch(/differs/);
    expect(validateCandidate(model, index, plan, plan.text).findings[0]?.message).toBe(
      'Newly unresolved reference.',
    );
  });

  it('invalidates approvals on proposal edits and rejects stale revisions after undo or replacement', async () => {
    const draft = makeDraft('A', { operation: 'rename', value: 'NEXT', updateReferences: true });
    expect(validate(draft)).toBe(true);
    transactions.approve(true);
    transactions.discard();
    expect(transactions.commit()).toBe(false);
    expect(validate(draft)).toBe(true);
    transactions.approve(true);
    expect(transactions.commit()).toBe(true);
    expect(validate(makeDraft('FREE', { operation: 'remove' }))).toBe(true);
    transactions.approve(true);
    expect(store.undo()).toBe(true);
    expect(transactions.commit()).toBe(false);
    expect(store.model()?.text).toBe(fixture);
    expect(validate(draft)).toBe(true);
    transactions.approve(true);
    await load('{"developerIntent":{"proposals":[{"id":"NEW"}]}}');
    expect(transactions.transaction()).toBeNull();
    expect(transactions.commit()).toBe(false);
  });

  it('exports only the committed revision and restores complete revisions on undo and redo', async () => {
    expect(
      validate(makeDraft('A', { operation: 'rename', value: 'NEXT', updateReferences: true })),
    ).toBe(true);
    expect(store.exportRevision()?.text).toBe(fixture);
    transactions.approve(true);
    transactions.commit();
    const exported = store.exportRevision()!;
    expect(exported.name).toBe('synthetic.studio-r2.json');
    expect(exported.text).toBe(store.model()?.text);
    expect(store.hasUnexportedChanges()).toBe(true);
    expect(store.close()).toBe(false);
    expect(await store.importFile(new File(['{}'], 'replacement.json'))).toBe(false);
    expect(store.undo()).toBe(true);
    expect(store.model()?.text).toBe(fixture);
    expect(store.redo()).toBe(true);
    expect(store.model()?.text).toBe(exported.text);
    store.markExportRequested(store.revision());
    expect(store.hasUnexportedChanges()).toBe(false);
    await load(exported.text, exported.name);
    expect(store.original()?.text).toBe(exported.text);
    expect(semantic.index()?.incoming(element('NEXT'))).toHaveLength(2);
    expect(store.history()).toHaveLength(1);
  });

  it('leaves the approved base revision unchanged if a concurrent import prevents commit', async () => {
    expect(validate(makeDraft('FREE', { operation: 'remove' }))).toBe(true);
    transactions.approve(true);
    let finish!: (data: ArrayBuffer) => void;
    const file = new File([], 'pending.json');
    Object.defineProperty(file, 'arrayBuffer', {
      value: () =>
        new Promise<ArrayBuffer>((resolve) => {
          finish = resolve;
        }),
    });
    const importing = store.importFile(file);
    expect(transactions.commit()).toBe(false);
    expect(store.model()?.text).toBe(fixture);
    expect(store.history()).toHaveLength(1);
    finish(new ArrayBuffer(0));
    expect(await importing).toBe(false);
    expect(store.model()?.text).toBe(fixture);
  });
});
