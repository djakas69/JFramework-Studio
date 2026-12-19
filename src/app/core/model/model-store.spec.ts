import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { entries, rawValue } from './json-model';
import { ModelStore } from './model-store';

function file(text: string, name = 'synthetic.json'): File {
  return new File([text], name, { type: 'application/json', lastModified: 1 });
}

const valid =
  '{"metadata":{"feature":"Synthetic feature","modelVersion":"test"},"architectureModel":[]}';

describe('ModelStore', () => {
  let store: ModelStore;
  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(ModelStore);
  });

  it('imports a local model and identifies its available metadata', async () => {
    expect(await store.importFile(file(valid))).toBe(true);
    const model = store.model()!;
    expect(model.file).toEqual({ name: 'synthetic.json', size: valid.length, lastModified: 1 });
    expect(model.metadata.map(({ label, node }) => [label, node.value])).toEqual([
      ['Feature', 'Synthetic feature'],
      ['Model version', 'test'],
    ]);
    expect(model.issues).toEqual([]);
    expect(store.status().kind).toBe('ready');
  });

  it.each([
    ['{"metadata":', 'Invalid JSON at line'],
    ['{"metadata":{},}', 'Invalid JSON at line'],
    ['{/* comment */}', 'Invalid JSON at line'],
    ['', 'The file is empty'],
    [' \r\n\t', 'The file is empty'],
    ['[]', 'must have a JSON object at the root'],
    ['null', 'must have a JSON object at the root'],
  ])('reports an import error for %j', async (text, message) => {
    expect(await store.importFile(file(text))).toBe(false);
    expect(store.model()).toBeNull();
    expect(store.status()).toMatchObject({
      kind: 'failed',
      issues: [{ severity: 'error', message: expect.stringContaining(message) }],
    });
  });

  it('preserves the current model after a failed replacement', async () => {
    await store.importFile(file(valid));
    const previous = store.model();
    expect(await store.importFile(file('[', 'invalid.json'))).toBe(false);
    expect(store.status()).toMatchObject({ kind: 'failed', file: { name: 'invalid.json' } });
    expect(store.model()).toBe(previous);
  });

  it('warns about a scalar section while still opening the model', async () => {
    expect(
      await store.importFile(file('{"metadata":{"modelVersion":2},"architectureModel":null}')),
    ).toBe(true);
    expect(store.model()?.metadata[0]?.node.type).toBe('number');
    expect(store.model()?.issues).toEqual([
      {
        severity: 'warning',
        message: expect.stringContaining('recognized section contains a scalar'),
      },
    ]);
  });

  it('keeps unknown properties, duplicate names and exact JSON tokens', async () => {
    const text =
      '\uFEFF{\r\n  "unknown": {"__proto__":9007199254740993,"repeat":1,"repeat":2}, "":null\r\n}\r\n';
    await store.importFile(file(text));
    const model = store.model()!;
    const top = Array.from(entries(model.root));
    expect(top.map(({ key }) => key)).toEqual(['unknown', '']);
    const nested = Array.from(entries(top[0]!.node));
    expect(nested.map(({ key }) => key)).toEqual(['__proto__', 'repeat', 'repeat']);
    expect(nested.map(({ node }) => rawValue(model, node))).toEqual(['9007199254740993', '1', '2']);
    expect(model.text).toBe(text);
    expect(Object.isFrozen(model.root)).toBe(true);
    expect(model.issues.map((issue) => issue.severity)).toEqual(['warning', 'warning', 'warning']);
  });

  it('can replace and close models', async () => {
    await store.importFile(file(valid));
    await store.importFile(file('{"another":true}', 'replacement.json'));
    expect(store.model()?.file.name).toBe('replacement.json');
    expect(store.model()?.text).toBe('{"another":true}');
    store.close();
    expect(store.model()).toBeNull();
    expect(store.status().kind).toBe('idle');
    expect(await store.importFile(file(valid))).toBe(true);
  });

  it('ignores a read that finishes after a newer import or close', async () => {
    const slow = file(valid, 'slow.json');
    let complete!: (buffer: ArrayBuffer) => void;
    vi.spyOn(slow, 'arrayBuffer').mockReturnValue(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    const first = store.importFile(slow);
    await store.importFile(file(valid, 'latest.json'));
    complete(await file(valid).arrayBuffer());
    expect(await first).toBe(false);
    expect(store.model()?.file.name).toBe('latest.json');

    const second = store.importFile(slow);
    store.close();
    expect(await second).toBe(false);
    expect(store.model()).toBeNull();
    expect(store.status().kind).toBe('idle');
  });
});
