import { describe, expect, it } from 'vitest';
import { inspectModel } from '../../../core/model/model-import';
import { buildSemanticIndex } from '../../../core/model/semantic-index';
import { projectDependencies } from '../dependency-graph-data';
import { analyzeChange } from './change-impact-engine';
import {
  createProposal,
  initialDraft,
  proposalProperties,
  type ProposalDraft,
} from './change-proposal';

const source = `{
  "developerIntent":{"proposals":[
    {"id":"A","name":"Root","relatedIntent":"B","exceptionTo":"B"},
    {"id":"B","name":"Neighbor","relatedIntent":"C"},
    {"id":"C","relatedIntent":"B"},
    {"id":"D","relatedIntent":"NEW"},
    {"id":"Q","relatedIntent":"A"},
    {"id":"M","name":"Isolated verification-like text","description":"Example test"}
  ]},
  "functionalVerificationModel":{"tests":[
    {"id":"TEST","name":"Example test","relatedIntent":"C","targetStatus":"pending implementation","originalEvidenceStatus":"user verified original"}
  ]},
  "legacyModel":{"developerIntent":{"proposals":[{"originalId":"A","relatedIntent":"B"},{"originalId":"B"}]}}
}`;

function fixture(text = source) {
  const inspected = inspectModel(
    { name: 'synthetic.json', size: text.length, lastModified: 0 },
    text,
  );
  if (!('model' in inspected)) throw new Error('Synthetic fixture should parse');
  const model = inspected.model;
  const index = buildSemanticIndex(model);
  const projection = projectDependencies(index);
  const element = (id: string, context = 'current') =>
    index.elements.find((item) => item.identifier === id && item.context === context)!;
  const run = (id: string, draft: Partial<ProposalDraft> = {}, context = 'current') => {
    const input = createProposal(model, element(id, context), {
      ...initialDraft,
      type: 'modify-behavior',
      ...draft,
    });
    if ('error' in input) throw new Error(input.error);
    return analyzeChange(index, projection, input.proposal);
  };
  return { model, index, element, run };
}

describe('Change proposals and analysis', () => {
  const { model, index, element, run } = fixture();

  it('creates a property proposal with the exact current JSON value and preserves the snapshot', () => {
    const a = element('A');
    const name = proposalProperties(model, a).find((property) => property.key === 'name')!;
    const impact = run('A', {
      type: 'modify-property',
      propertyOffset: name.offset,
      proposedValue: '"Proposed name"',
    });
    expect(impact.proposal).toMatchObject({
      element: a,
      currentValue: '"Root"',
      proposedValue: '"Proposed name"',
      property: { path: '$["developerIntent"]["proposals"][0]["name"]' },
    });
    expect(impact.integrity.findings).toHaveLength(0);
    expect(impact.review.some((record) => record.rule === 'Developer intent review')).toBe(true);
    expect(model.text).toBe(source);
    expect(index.elements.find((item) => item === a)?.name).toBe('Root');
    expect(
      createProposal(model, a, {
        ...initialDraft,
        propertyOffset: name.offset,
        proposedValue: 'bad json',
      }),
    ).toHaveProperty('error');
  });

  it('reports newly unresolved parallel references and formerly unresolved references that gain a target', () => {
    const impact = run('B', { type: 'rename', proposedValue: 'NEW' });
    const findings = impact.integrity.findings.filter((finding) => finding.kind === 'reference');
    expect(
      findings
        .filter((finding) => finding.after.resolution === 'unresolved')
        .map((finding) => finding.reference.property),
    ).toEqual(['relatedIntent', 'exceptionTo', 'relatedIntent']);
    expect(findings.find((finding) => finding.reference.identifier === 'NEW')).toMatchObject({
      before: { resolution: 'unresolved' },
      after: { resolution: 'resolved', target: { identityOffset: element('B').identityOffset } },
    });
    expect(impact.graph.edges.some((edge) => edge.reference.identifier === 'NEW')).toBe(true);
    expect(
      findings.some((finding) => finding.reference.sourcePath.startsWith('$["legacyModel"]')),
    ).toBe(false);
    expect(model.text).toBe(source);
    expect(element('B').identifier).toBe('B');
  });

  it('reports a scoped identifier conflict and newly ambiguous references', () => {
    const impact = run('B', { type: 'rename', proposedValue: 'A' });
    expect(impact.integrity.findings).toContainEqual(
      expect.objectContaining({
        kind: 'conflict',
        conflicts: [element('A')],
      }),
    );
    expect(impact.integrity.findings).toContainEqual(
      expect.objectContaining({
        kind: 'reference',
        reference: expect.objectContaining({ identifier: 'A' }),
        before: expect.objectContaining({ target: element('A') }),
        after: expect.objectContaining({
          resolution: 'ambiguous',
          candidates: expect.arrayContaining([element('A')]),
        }),
      }),
    );
  });

  it('removes one duplicate and reports the surviving target instead of a broken reference', () => {
    const duplicate = fixture(
      '{"developerIntent":{"proposals":[{"id":"DUP","name":"First"},{"id":"DUP","name":"Second"},{"id":"SOURCE","relatedIntent":"DUP"}]}}',
    );
    const impact = duplicate.run('DUP', { type: 'remove' });
    expect(impact.integrity.findings).toHaveLength(1);
    expect(impact.integrity.findings[0]).toMatchObject({
      before: { resolution: 'ambiguous' },
      after: { resolution: 'resolved', target: { name: 'Second' } },
    });
  });

  it('checks nested identities on removal and excludes declarations inside the removed subtree', () => {
    const nested = fixture(
      '{"developerIntent":{"proposals":[{"id":"A"}]},"behaviourModel":{"workflows":[{"id":"W","operations":[{"id":"O","relatedIntent":"A"}]}],"fallbacks":[{"operation":"O"}]}}',
    );
    const impact = nested.run('W', { type: 'remove' });
    expect(impact.integrity.removedDeclarations).toBe(1);
    expect(impact.integrity.findings).toHaveLength(1);
    expect(impact.integrity.findings[0]).toMatchObject({
      reference: { identifier: 'O', sources: [] },
      before: { resolution: 'resolved' },
      after: { resolution: 'unresolved' },
    });
  });

  it('separates direct and indirect candidates, preserves paths and handles cycles', () => {
    const impact = run('A', { depth: 3 });
    const direct = impact.related.find((item) => item.element.identifier === 'B')!;
    const indirect = impact.related.find((item) => item.element.identifier === 'C')!;
    expect(direct).toMatchObject({ classification: 'direct', distance: 1, directions: 'outgoing' });
    expect(direct.directReferences.map((step) => step.edge.reference.property)).toEqual([
      'relatedIntent',
      'exceptionTo',
    ]);
    expect(
      indirect.path.map((step) => [step.from.identifier, step.to.identifier, step.direction]),
    ).toEqual([
      ['A', 'B', 'outgoing'],
      ['B', 'C', 'incoming'],
    ]);
    expect(impact.related.filter((item) => item.element.identifier === 'B')).toHaveLength(1);
    expect(impact.related.every((item) => item.element.context === 'current')).toBe(true);
    expect(
      run('A', { depth: 3 }, 'historical').related.map((item) => [
        item.element.identifier,
        item.element.context,
      ]),
    ).toEqual([['B', 'historical']]);
  });

  it('recognizes connected verification records and reports unknown coverage without connections', () => {
    const impact = run('A', { depth: 3 });
    expect(impact.verification).toEqual([
      expect.objectContaining({
        candidate: expect.objectContaining({ element: element('TEST'), distance: 3 }),
        verifiedOutcomes: [
          { property: 'originalEvidenceStatus', value: 'user verified original', verified: true },
        ],
      }),
    ]);
    const standalone = run('M');
    expect(standalone.verification).toEqual([]);
    expect(standalone.review).toContainEqual(
      expect.objectContaining({ rule: 'Verification coverage unknown' }),
    );
  });

  it('surfaces incomplete traversal and keeps graph limits including diagnostics', () => {
    const bounded = fixture(
      JSON.stringify({
        developerIntent: {
          proposals: [
            { id: 'HUB' },
            ...Array.from({ length: 60 }, (_, i) => ({ id: 'P-' + i, relatedIntent: 'HUB' })),
          ],
        },
      }),
    );
    const result = bounded.run('HUB', { maxNodes: 15, maxEdges: 30 });
    expect(result.graph.nodes).toHaveLength(15);
    expect(result.related).toHaveLength(14);
    expect(result.graph.omitted.limit).toBe(46);
    expect(result.review).toContainEqual(expect.objectContaining({ rule: 'Traversal boundary' }));
    expect(run('D').review).toContainEqual(
      expect.objectContaining({
        reference: expect.objectContaining({ resolution: 'unresolved' }),
      }),
    );
  });
});
