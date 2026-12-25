import { describe, it, expect } from 'vitest';
import { inspectModel } from '../model/model-import';
import { buildSemanticIndex } from '../model/semantic-index';
import { projectSystem, views, adjacent } from './projection';
import { scopeGraph, preset, nodeLimit, linkLimit } from './slice';

const source = JSON.stringify({
  conceptualModel: Array.from({ length: 95 }, (_, i) => ({
    id: 'C-' + i,
    name: 'Synthetic ' + i,
    description: 'concept description ' + i,
  })),
  behaviourModel: {
    workflows: [
      {
        id: 'FLOW',
        trigger: 'ACT',
        classification: 'observedSourceFact',
        steps: [{ id: 'STEP-A' }, { id: 'STEP-B' }],
      },
    ],
  },
  userInterfaceModel: { actions: [{ id: 'ACT', workflow: 'FLOW', relatedIntent: 'IDEA' }] },
  businessRules: [1, 2].map((revision) => ({
    id: 'RULE-' + revision,
    classification: 'developerIntent',
    governingDecision: { decisionId: 'DEC', revision },
  })),
  developerIntent: {
    decisions: [{ id: 'DEC', status: 'Approved', revision: 2 }],
    proposals: [{ id: 'IDEA', relatedContracts: ['API', 'MISSING'] }],
  },
  externalContracts: { services: [{ id: 'API' }] },
});
const result = inspectModel(
  { name: 'synthetic.json', size: source.length, lastModified: 0 },
  source,
);
if (!('model' in result)) throw Error('Invalid synthetic fixture');
const { model } = result;
const index = buildSemanticIndex(model);
const p = projectSystem(model, index);
const lens = preset(p);
const find = (id: string) => [...p.nodes.values()].find((n) => n.id === id)!;
describe('Synthetic system projection', () => {
  it('matches only complete declaration identifiers in exact mode', () => {
    const filter = { ...lens, query: ' c-9 ' };
    expect(scopeGraph(p, p.root, filter).shown.length).toBe(6);
    const exact = { ...filter, exactId: true };
    const scope = scopeGraph(p, p.root, exact);
    expect(scope.shown.map((v) => v.id)).toEqual(['C-9']);
    expect(scope.nodes).toEqual([p.top, find('C-9')]);
    expect(scopeGraph(p, p.root, { ...exact, query: 'Synthetic 94' }).shown).toHaveLength(0);
    expect(scopeGraph(p, p.root, { ...exact, query: 'MISSING' }).shown).toHaveLength(0);
    expect(scopeGraph(p, p.root, { ...exact, categories: [] }).shown).toHaveLength(0);
  });
  it('bounds large categories and keeps every declaration reachable', () => {
    const group = find('C-0').category;
    const key = [...p.nodes.values()].find((n) => n.group === group)!.key;
    const first = scopeGraph(p, key, lens);
    expect(first.remaining).toBe(95 - nodeLimit);
    const ids = new Set<string>();
    for (let page = 0; page < first.pages; page++) {
      const s = scopeGraph(p, key, lens, page);
      expect(s.nodes.length).toBeLessThanOrEqual(nodeLimit + 1);
      expect(s.links.length).toBeLessThanOrEqual(linkLimit);
      s.shown.forEach((n) => ids.add(n.id));
    }
    expect(ids.size).toBe(95);
  });
  it('searches names, ids and descriptions without changing source', () => {
    for (const query of ['C-94', 'Synthetic 94', 'description 94']) {
      expect(scopeGraph(p, p.root, { ...lens, query }).shown.map((n) => n.id)).toEqual(['C-94']);
    }
    expect(scopeGraph(p, p.root, { ...lens, categories: [] }).shown).toHaveLength(0);
    expect(model.text).toEqual(source);
  });
  it('keeps unresolved endpoints distinct from declarations', () => {
    const issue = find('MISSING');
    expect(issue.diagnostic).toBeTruthy();
    expect(issue.element).toBeUndefined();
    expect(adjacent(p, issue.key).some((e) => e.source === find('IDEA').key)).toBe(true);
  });
  it('separates activity order, containment and transitions', () => {
    expect(find('FLOW').authority).toBe('Source fact');
    expect(adjacent(p, find('FLOW').key).some((e) => e.type === 'Containment')).toBe(true);
    expect([...p.links.values()].some((e) => e.type === 'Workflow transition')).toBe(false);
  });
  it('requires an approved decision at the exact declared revision', () => {
    expect(find('RULE-2').authority).toBe('Approved target');
    expect(find('RULE-1').authority).toBe('Proposed or unresolved');
  });
  it('limits cyclic walks and separates indirect neighbours', () => {
    const start = find('ACT').key;
    const s = scopeGraph(p, start, { ...lens, indirect: true, direct: false });
    expect(s.links.some((e) => e.via?.length === 2)).toBe(true);
    expect(new Set(s.nodes.map((n) => n.key)).size).toBe(s.nodes.length);
    expect(scopeGraph(p, start, { ...lens, outgoing: false }).shown.map((n) => n.id)).toEqual([
      'FLOW',
    ]);
    expect(scopeGraph(p, start, { ...lens, outgoing: false, incoming: false }).shown).toHaveLength(
      0,
    );
    expect(scopeGraph(p, start, { ...lens, relations: [] }).links.length).toBe(0);
  });
  it('keeps one feature projection across every perspective', () => {
    for (const view of views) expect(scopeGraph(p, p.root, preset(p, view)).focus).toBe(p.top);
    expect(
      scopeGraph(p, p.root, { ...lens, origins: ['Source fact'], query: 'FLOW' }).shown,
    ).toEqual([find('FLOW')]);
  });
});
