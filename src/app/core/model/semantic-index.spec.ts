import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { filterElements } from './element-index';
import { inspectModel } from './model-import';
import { ModelStore } from './model-store';
import { SemanticModel } from './semantic-model';
import { buildSemanticIndex } from './semantic-index';

const source = `{
  "metadata":{"baseline":{"id":"DOC","filename":"fixture.txt"},"parentArtifact":"DOC",
    "previousLineage":{"artifact":"DOC"}},
  "architectureModel":[{"id":"DUP","name":"First"}],
  "architectureModel":[{"id":"DUP","name":"Second"}],
  "conceptualModel":[{"id":"DUP","id":"ALIAS","meaning":"Preserves both identity properties"},
    {"id":"SRC","name":"Link origin","description":"Example description","status":"pendingReview",
      "relatedIntent":"MISSING","memo":"PROPOSAL","targetId":"PROPOSAL","evidence":{"artifact":"DOC"}}],
  "behaviourModel":{"workflows":[{"id":"FLOW","name":"Target flow"}]},
  "userInterfaceModel":{"actions":[{"id":"ACT","workflow":"FLOW","relatedIntent":"PROPOSAL"}]},
  "businessRules":[{"id":"RULE","statement":"Synthetic rule"}],
  "developerIntent":{"proposals":[{"id":"PROPOSAL","relatedContracts":["CONTRACT","MISSING",false]}]},
  "externalContracts":{"baseUrl":{"value":"https://example.test/service"},"services":[{"id":"CONTRACT"}]},
  "legacyModel":{"behaviourModel":{"workflows":[{"originalId":"FLOW","name":"Prior flow"}]},
    "userInterfaceModel":{"actions":[{"originalId":"OLD-ACT","workflow":"FLOW"}]}}
}`;
const result = inspectModel(
  { name: 'synthetic.json', size: source.length, lastModified: 0 },
  source,
);
if (!('model' in result)) throw new Error('Synthetic fixture should parse');
const { model } = result;

describe('Semantic element and reference indexes', () => {
  const index = buildSemanticIndex(model);
  const element = (id: string, context = 'current') =>
    index.elements.find((item) => item.identifier === id && item.context === context)!;

  it('indexes observed collection categories, fields and source locations', () => {
    expect(element('SRC')).toMatchObject({
      section: 'conceptualModel',
      category: 'Concept',
      identityProperty: 'id',
      name: 'Link origin',
      description: 'Example description',
      status: { property: 'status', value: 'pendingReview' },
      path: '$["conceptualModel"][1]',
      identityPath: '$["conceptualModel"][1]["id"]',
    });
    expect(element('RULE').description).toBe('Synthetic rule');
    expect(element('FLOW', 'historical')).toMatchObject({
      identityProperty: 'originalId',
      section: 'legacyModel',
      category: 'Workflow',
    });
    expect(element('FLOW').identityOffset).not.toBe(element('FLOW', 'historical').identityOffset);
    expect(model.text).toBe(source);
  });

  it('preserves duplicate properties and detects repeats only within compatible scopes', () => {
    const duplicates = index.elements.filter(
      (item) => item.identifier === 'DUP' && item.category === 'Architecture component',
    );
    expect(duplicates).toHaveLength(2);
    expect(duplicates.map((item) => item.path)).toEqual([
      '$["architectureModel"][0]',
      '$["architectureModel"][0]',
    ]);
    expect(new Set(duplicates.map((item) => item.identityOffset)).size).toBe(2);
    expect(element('ALIAS').node).toBe(
      index.elements.find((item) => item.identifier === 'DUP' && item.category === 'Concept')?.node,
    );
    expect(index.diagnostics.map(({ kind, elements }) => [kind, elements.length])).toEqual([
      ['repeated-current', 2],
      ['historical-reuse', 2],
    ]);
    expect(
      index.elements.find((item) => item.identifier === 'DUP' && item.category === 'Concept')
        ?.identityOffset,
    ).not.toBe(element('ALIAS').identityOffset);
  });

  it('resolves exact typed references and handles current and historical targets separately', () => {
    const action = element('ACT');
    const flow = element('FLOW');
    const pastFlow = element('FLOW', 'historical');
    expect(
      index.outgoing(action).map(({ property, target }) => [property, target?.identifier]),
    ).toEqual([
      ['workflow', 'FLOW'],
      ['relatedIntent', 'PROPOSAL'],
    ]);
    expect(index.outgoing(action)[0]).toMatchObject({
      target: flow,
      resolution: 'resolved',
      sourcePath: '$["userInterfaceModel"]["actions"][0]["workflow"]',
    });
    expect(index.incoming(flow).map((link) => link.sources[0]?.identifier)).toEqual(['ACT']);
    expect(index.incoming(pastFlow).map((link) => link.sources[0]?.identifier)).toEqual([
      'OLD-ACT',
    ]);
    expect(index.outgoing(element('PROPOSAL')).map((link) => link.resolution)).toEqual([
      'resolved',
      'unresolved',
      'unsupported',
    ]);
  });

  it('separates evidence and lineage from semantic links and flags unknown conventions', () => {
    const declared = index.outgoing(element('SRC'));
    expect(declared.map((link) => [link.property, link.resolution, link.kind])).toEqual([
      ['relatedIntent', 'unresolved', 'semantic'],
      ['targetId', 'unsupported', 'unclassified'],
      ['artifact', 'unsupported', 'evidence'],
    ]);
    expect(index.incoming(element('DOC'))).toEqual([]);
    expect(index.references.filter((link) => link.kind === 'lineage')).toHaveLength(2);
    expect(index.references.filter((link) => link.resolution === 'external')).toHaveLength(1);
    expect(index.references.some((link) => link.property === 'memo')).toBe(false);
  });

  it('returns every scoped ambiguous candidate without adding fictitious incoming links', () => {
    const text =
      '{"architectureModel":[{"id":"X","adapter":"Y"},{"id":"Y"}],"architectureModel":[{"id":"Y"}],"businessRules":[{"id":"Y"}]}';
    const result = inspectModel(model.file, text);
    if (!('model' in result)) throw new Error('Synthetic fixture should parse');
    const duplicateIndex = buildSemanticIndex(result.model);
    const [reference] = duplicateIndex.references;
    expect(reference).toMatchObject({
      resolution: 'ambiguous',
      property: 'adapter',
      identifier: 'Y',
    });
    expect(reference?.target).toBeUndefined();
    expect(reference?.candidates).toHaveLength(2);
    expect(
      reference?.candidates.flatMap((candidate) => duplicateIndex.incoming(candidate)),
    ).toEqual([]);
  });

  it('filters by all requested fields and searches IDs, labels and descriptions', () => {
    const filters = { section: null, category: null, status: null, context: null, query: '' };
    expect(
      filterElements(index.elements, {
        query: 'example description',
        section: 'conceptualModel',
        category: 'Concept',
        status: 'pendingReview',
        context: 'current',
      }),
    ).toEqual([element('SRC')]);
    expect(filterElements(index.elements, { ...filters, query: 'prior flow' })).toEqual([
      element('FLOW', 'historical'),
    ]);
    expect(
      filterElements(index.elements, { ...filters, query: 'flow', context: 'current' }),
    ).toEqual([element('FLOW')]);
    expect(filterElements(index.elements, { ...filters, status: 'Pending Review' })).toEqual([]);
  });
});

describe('SemanticModel lifecycle', () => {
  it('rebuilds on replacement, preserves on failure and invalidates on close', async () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(ModelStore);
    const semantic = TestBed.inject(SemanticModel);
    expect(semantic.index()).toBeNull();
    await store.importFile(new File([source], 'synthetic.json'));
    const first = semantic.index();
    expect(first?.summary.elements).toBeGreaterThan(1);
    await store.importFile(new File(['['], 'invalid.json'));
    expect(semantic.index()).toBe(first);
    const next = '{"conceptualModel":[{"id":"NEW"}]}';
    await store.importFile(new File([next], 'another.json'));
    expect(semantic.index()?.elements.map((item) => item.identifier)).toEqual(['NEW']);
    expect(store.model()?.text).toBe(next);
    store.close();
    expect(semantic.index()).toBeNull();
  });
});
