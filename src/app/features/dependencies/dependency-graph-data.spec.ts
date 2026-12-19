import { describe, expect, it } from 'vitest';
import { inspectModel } from '../../core/model/model-import';
import { buildSemanticIndex } from '../../core/model/semantic-index';
import {
  defaultGraphOptions,
  focusDependencies,
  projectDependencies,
  type GraphOptions,
} from './dependency-graph-data';
import { largeDependencyFixture } from './dependency-graph.fixture';

const source = `{
  "developerIntent":{"proposals":[
    {"id":"A","name":"Root","relatedIntent":"B","exceptionTo":"B","evidence":{"artifact":"B"}},
    {"id":"B","name":"Neighbor","status":"ready","relatedIntent":"C"},
    {"id":"C","relatedIntent":"A"},
    {"id":"D","relatedIntent":"A"},
    {"id":"U","relatedIntent":"missing"},
    {"id":"P","relatedIntent":"duplicate"},
    {"id":"duplicate"},{"id":"duplicate"}
  ]},
  "conceptualModel":[{"id":"M","relatedIntent":"A"}],
  "legacyModel":{"developerIntent":{"proposals":[{"originalId":"A","relatedIntent":"B"},{"originalId":"B"}]}},
  "featureScope":{"real":["CONTRACT"]},
  "externalContracts":{"baseUrl":{"value":"https://example.test/"},"services":[{"id":"CONTRACT"}]}
}`;

function inspect(text: string) {
  const result = inspectModel({ name: 'synthetic.json', lastModified: 0, size: text.length }, text);
  if (!('model' in result)) throw new Error('Synthetic fixture should parse');
  return result.model;
}

describe('Dependency graph projection', () => {
  const model = inspect(source);
  const index = buildSemanticIndex(model);
  const projection = projectDependencies(index);
  const element = (id: string, context = 'current') =>
    index.elements.find((item) => item.identifier === id && item.context === context)!;
  const focus = (id: string, options: Partial<GraphOptions> = {}, expansions: number[] = []) =>
    focusDependencies(projection, element(id).identityOffset, expansions, {
      ...defaultGraphOptions,
      ...options,
    });

  it('uses the existing indexed reference occurrences and keeps parallel edges individually inspectable', () => {
    const graph = focus('A', { direction: 'outgoing' });
    expect(graph.nodes.map((node) => node.identifier)).toEqual(['A', 'B']);
    expect(graph.edges.map((edge) => edge.reference.property)).toEqual([
      'relatedIntent',
      'exceptionTo',
    ]);
    expect(new Set(graph.edges.map((edge) => edge.id)).size).toBe(2);
    expect(new Set(graph.edges.map((edge) => edge.reference.sourcePath)).size).toBe(2);
    expect(graph.edges.every((edge) => index.references.includes(edge.reference))).toBe(true);
    expect(projection.withoutSource).toBe(1);
    expect(projection.properties).not.toContain('artifact');
    expect(model.text).toBe(source);
  });

  it('traverses incoming, outgoing and both directions with depth and cycle protection', () => {
    expect(focus('A', { direction: 'incoming' }).nodes.map((node) => node.identifier)).toEqual([
      'A',
      'C',
      'D',
      'M',
    ]);
    expect(focus('A').nodes.map((node) => node.identifier)).toEqual(['A', 'C', 'D', 'M', 'B']);
    const deep = focus('A', { direction: 'outgoing', depth: 5 });
    expect(deep.nodes.map((node) => node.identifier)).toEqual(['A', 'B', 'C']);
    expect(deep.edges.map((edge) => edge.target?.identifier)).toEqual(['B', 'B', 'C', 'A']);
    expect(focus('A', { direction: 'outgoing', depth: 1 }).omitted.depth).toBe(1);
  });

  it('expands locally from a selected node without altering the focus', () => {
    const graph = focus('A', { direction: 'outgoing' }, [element('B').identityOffset]);
    expect(graph.nodes.map((node) => node.identifier)).toEqual(['A', 'B', 'C']);
    expect(graph.edges.map((edge) => edge.reference.property)).toEqual([
      'relatedIntent',
      'exceptionTo',
      'relatedIntent',
      'relatedIntent',
    ]);
  });

  it('keeps current and historical occurrences distinct', () => {
    const graph = focusDependencies(
      projection,
      element('A', 'historical').identityOffset,
      [],
      defaultGraphOptions,
    );
    expect(graph.nodes).toEqual([element('A', 'historical'), element('B', 'historical')]);
    expect(graph.edges[0]?.target).toBe(element('B', 'historical'));
  });

  it.each([
    ['U', 'unresolved'],
    ['P', 'ambiguous'],
  ])('projects %s as a diagnostic endpoint', (id, status) => {
    const graph = focus(id);
    expect(graph.nodes).toHaveLength(1);
    expect(graph.diagnosticCount).toBe(1);
    expect(graph.edges[0]).toMatchObject({ target: undefined, reference: { resolution: status } });
    expect(focus(id, { resolution: 'resolved' }).omitted.filtered).toBe(1);
  });

  it('filters both reference and neighbor properties and reports omissions separately', () => {
    const graph = focus('A', {
      category: 'Intent proposal',
      section: 'developerIntent',
      context: 'current',
      status: 'ready',
      property: 'exceptionTo',
      resolution: 'resolved',
    });
    expect(graph.nodes.map((node) => node.identifier)).toEqual(['A', 'B']);
    expect(graph.edges.map((edge) => edge.reference.property)).toEqual(['exceptionTo']);
    expect(graph.omitted.filtered).toBeGreaterThan(0);
    expect(graph.diagnosticCount).toBe(0);
  });

  it('enforces node and edge limits and counts skipped relationships', () => {
    const graph = focus('A', { maxNodes: 2, maxEdges: 1 });
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges).toHaveLength(1);
    expect(graph.omitted.limit).toBeGreaterThan(0);
    const diagnostic = focus('U', { maxNodes: 1 });
    expect(diagnostic.diagnosticCount).toBe(0);
    expect(diagnostic.omitted.limit).toBe(1);
  });

  it('bounds a generated 6,000-element model and reports measured local timings', () => {
    const text = largeDependencyFixture(6000);
    const start = performance.now();
    const large = buildSemanticIndex(inspect(text));
    const indexed = performance.now();
    const graphData = projectDependencies(large);
    const projected = performance.now();
    const graph = focusDependencies(
      graphData,
      large.elements[0]!.identityOffset,
      [],
      defaultGraphOptions,
    );
    const focused = performance.now();
    expect(large.elements).toHaveLength(6000);
    expect(large.summary.resolved).toBe(5999);
    expect(graph.nodes).toHaveLength(40);
    expect(graph.edges).toHaveLength(39);
    expect(graph.omitted.limit).toBe(5960);
    console.info(
      `6,000-element synthetic dependency model: parse/index ${(indexed - start).toFixed(1)} ms, project ${(projected - indexed).toFixed(1)} ms, focus ${(focused - projected).toFixed(1)} ms.`,
    );
  });
});
