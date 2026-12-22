import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  prepareDocument,
  emptyDraft,
} from '../../features/model-explorer/editing/candidate-document';
import { validateCandidate } from '../../features/model-explorer/editing/candidate-validation';
import {
  defaultGraphOptions,
  focusDependencies,
  projectDependencies,
} from '../../features/dependencies/dependency-graph-data';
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

describe('Reconciled model relationships', () => {
  function inspect(text: string) {
    const result = inspectModel(model.file, text);
    if ('issues' in result) throw new Error('Reconciled fixture must parse');
    const index = buildSemanticIndex(result.model);
    const element = (id: string, context = 'current') =>
      index.elements.find((item) => item.identifier === id && item.context === context)!;
    return { model: result.model, index, element };
  }

  const referenceModel = readFileSync('MVP/13/FEAT-001.reconciled-candidate-model.json', 'utf8');

  it('resolves all declared FEAT-001 links in both directions and keeps envelope fields out', () => {
    const { index, element } = inspect(referenceModel);
    const expected = {
      'TEST-001': ['WF-001'],
      'TEST-002': ['BR-001'],
      'TEST-003': ['WF-001'],
      'TEST-004': ['TF-002'],
      'TEST-005': ['BR-002', 'DI-001@13'],
      'TEST-006': ['BR-002', 'DI-001@13'],
      'TEST-007': ['BR-003', 'DI-002@17'],
      'BR-002': ['DI-001@13', 'BR-001'],
      'BR-003': ['DI-002@17', 'TF-003'],
      'DI-001': ['BR-001', 'BR-002'],
      'DI-002': ['TF-003', 'BR-003'],
    };
    for (const [source, targets] of Object.entries(expected)) {
      const owner = element(source);
      const outgoing = index.outgoing(owner).filter((reference) => reference.kind === 'semantic');
      expect(
        outgoing.map(
          ({ target, scope }) =>
            target?.identifier + (scope?.revision === undefined ? '' : '@' + scope.revision),
        ),
      ).toEqual(targets);
      for (const reference of outgoing)
        expect(index.incoming(reference.target!)).toContain(reference);
    }
    expect(index.summary).toEqual({
      elements: 40,
      recognized: 20,
      resolved: 20,
      unresolved: 0,
      ambiguous: 0,
    });
    expect(element('DI-001')).toMatchObject({ category: 'Developer decision', revision: 13 });
    expect(element('TEST-005').category).toBe('Verification test');
    expect(
      index.incoming(element('DI-001')).find(({ sources }) => sources.length === 0),
    ).toMatchObject({
      sourcePath: '$["developerIntent"]["scopeChangeProposals"][0]["decisionId"]',
    });
  });

  it('distinguishes revision mismatch, duplicate exact revisions, malformed declarations and missing targets', () => {
    const { index, element } = inspect(
      JSON.stringify({
        businessRules: [{ id: 'B', governingDecision: { decisionId: 'D', revision: 13 } }],
        functionalVerificationModel: {
          scenarios: [
            { id: 'T1', basis: 'Missing', governingDecision: { decisionId: 'D', revision: 14 } },
            { id: 'T2', basis: false, governingDecision: { decisionId: 'D', revision: '13' } },
            { id: 'T3', governingDecision: { revision: 13 } },
            { id: 'T4', governingDecision: { decisionId: 'Absent', revision: 13 } },
          ],
        },
        developerIntent: {
          decisions: [
            { id: 'D', revision: 13 },
            { id: 'D', revision: 13 },
            { id: 'D', revision: 15 },
          ],
        },
      }),
    );
    expect(index.outgoing(element('B'))[0]).toMatchObject({
      resolution: 'ambiguous',
      candidates: [{ revision: 13 }, { revision: 13 }].map(({ revision }) =>
        expect.objectContaining({ revision }),
      ),
    });
    expect(index.outgoing(element('T1'))[0]).toMatchObject({
      resolution: 'unresolved',
      identifier: 'Missing',
    });
    expect(index.outgoing(element('T1'))[1]).toMatchObject({
      resolution: 'unresolved',
      note: expect.stringContaining('revision mismatch'),
    });
    expect(index.outgoing(element('T2')).map(({ resolution }) => resolution)).toEqual([
      'unsupported',
      'unsupported',
    ]);
    expect(index.outgoing(element('T3'))[0]).toMatchObject({ resolution: 'unsupported' });
    expect(index.outgoing(element('T4'))[0]).toMatchObject({
      resolution: 'unresolved',
      note: expect.not.stringContaining('mismatch'),
    });
    expect(index.incoming(element('D'))).toEqual([]);
  });

  it('selects an exact decision revision and resolves only declared locations in the source context', () => {
    const { index, element } = inspect(
      JSON.stringify({
        businessRules: [{ id: 'B', description: 'D' }],
        conceptualModel: [
          { id: 'B', basis: 'B', governingDecision: { decisionId: 'D', revision: 13 } },
        ],
        developerIntent: {
          decisions: [
            { id: 'D', revision: 12, relatedDecisionIds: ['E'] },
            {
              id: 'D',
              revision: 13,
              evidenceReferences: [{ relatedRule: 'B' }],
              questionIds: ['Q'],
            },
            {
              id: 'E',
              revision: 1,
              modelLocations: ['/businessRules/0/description', '/businessRules/0/~2', 'B'],
            },
          ],
        },
        openQuestions: [{ id: 'Q' }],
        traceability: { relatedRule: 'B', decisionId: 'D' },
        legacyModel: {
          businessRules: [{ originalId: 'B' }],
          functionalVerificationModel: {
            scenarios: [
              { originalId: 'T', basis: 'B', governingDecision: { decisionId: 'D', revision: 13 } },
            ],
          },
          developerIntent: {
            decisions: [{ originalId: 'D', revision: 13, modelLocations: ['/businessRules/0'] }],
          },
        },
        functionalVerificationModel: {
          scenarios: [
            { id: 'T', basis: 'B', governingDecision: { decisionId: 'D', revision: 13 } },
          ],
        },
      }),
    );
    const current = index.outgoing(element('T'));
    expect(
      current.map(({ target }) => [target?.category, target?.context, target?.revision]),
    ).toEqual([
      ['Business rule', 'current', undefined],
      ['Developer decision', 'current', 13],
    ]);
    expect(index.outgoing(element('T', 'historical')).map(({ target }) => target?.context)).toEqual(
      ['historical', 'historical'],
    );
    expect(index.outgoing(element('D', 'historical'))[0]?.target).toBe(element('B', 'historical'));
    expect(index.outgoing(element('D'))[0]?.target).toBe(element('E'));
    expect(index.outgoing(element('E')).map(({ resolution }) => resolution)).toEqual([
      'resolved',
      'unsupported',
      'ambiguous',
    ]);
    expect(index.outgoing(element('E'))[0]?.target?.category).toBe('Business rule');
    expect(index.references.filter(({ kind }) => kind === 'semantic')).toHaveLength(9);
    expect(index.incoming(element('Q'))).toEqual([]);
  });

  it('traverses the rule and developer decision cycle once per occurrence', () => {
    const { index, element } = inspect(referenceModel);
    const graph = focusDependencies(
      projectDependencies(index),
      element('TEST-005').identityOffset,
      [],
      {
        ...defaultGraphOptions,
        direction: 'outgoing',
        depth: 5,
      },
    );
    expect(graph.nodes.map(({ identifier }) => identifier)).toEqual([
      'TEST-005',
      'BR-002',
      'DI-001',
      'BR-001',
    ]);
    expect(
      graph.edges.map(({ source, target }) => [source.identifier, target?.identifier]),
    ).toEqual(
      expect.arrayContaining([
        ['BR-002', 'DI-001'],
        ['DI-001', 'BR-002'],
      ]),
    );
    expect(new Set(graph.edges.map(({ id }) => id)).size).toBe(graph.edges.length);
  });

  it('blocks automatic rewriting of governing or approved intent and validates untouched bindings', () => {
    const { model, index, element } = inspect(referenceModel);
    const draft = {
      ...emptyDraft,
      operation: 'rename' as const,
      reason: 'Safety regression',
      value: 'NEW',
    };
    expect(
      prepareDocument(model, index, {
        ...draft,
        elementOffset: element('DI-001').identityOffset,
        updateReferences: true,
      }),
    ).toMatchObject({ error: expect.stringContaining('protected') });
    const rule = { ...draft, elementOffset: element('BR-002').identityOffset };
    expect(prepareDocument(model, index, { ...rule, updateReferences: true })).toMatchObject({
      error: expect.stringContaining('reference is protected'),
    });
    const plan = prepareDocument(model, index, rule);
    expect('error' in plan).toBe(false);
    if ('error' in plan) throw new Error(plan.error);
    expect(validateCandidate(model, index, plan, plan.text)).toMatchObject({ passed: false });
    expect(index.incoming(element('BR-002'))).toHaveLength(3);
  });

  it('preserves positional decision locators on rename and rejects removal that retargets them', () => {
    const { model, index, element } = inspect(
      JSON.stringify({
        businessRules: [{ id: 'FIRST' }, { id: 'SECOND' }],
        developerIntent: {
          decisions: [{ id: 'D', revision: 1, modelLocations: ['/businessRules/0'] }],
        },
      }),
    );
    const draft = {
      ...emptyDraft,
      reason: 'Safety regression',
      elementOffset: element('FIRST').identityOffset,
    };
    const rename = prepareDocument(model, index, {
      ...draft,
      operation: 'rename',
      value: 'RENAMED',
      updateReferences: true,
    });
    if ('error' in rename) throw new Error(rename.error);
    expect(rename.locations.map(({ kind }) => kind)).toEqual(['identity']);
    expect(validateCandidate(model, index, rename, rename.text).passed).toBe(true);

    const removal = prepareDocument(model, index, { ...draft, operation: 'remove' });
    if ('error' in removal) throw new Error(removal.error);
    expect(validateCandidate(model, index, removal, removal.text)).toMatchObject({
      passed: false,
      findings: expect.arrayContaining([
        expect.objectContaining({
          message: 'Reference would bind to a different target occurrence.',
        }),
      ]),
    });
  });
});
