import { describe, expect, it } from 'vitest';
import { inspectModel } from '../../core/model/model-import';
import { drawingEdges, workflowPositions } from './workflow-layout';
import { projectWorkflows } from './workflow-projection';

function diagrams(workflows: unknown[]) {
  const text = JSON.stringify({ behaviourModel: { workflows } });
  const result = inspectModel({ name: 'workflow.json', size: text.length, lastModified: 0 }, text);
  if (!('model' in result)) throw new Error('Invalid workflow fixture.');
  return projectWorkflows(result.model);
}

describe('workflow diagram presentation', () => {
  it('connects only adjacent legacy activities and retains separate explicit transitions', () => {
    const [legacy] = diagrams([
      {
        id: 'legacy',
        classification: 'observedSourceFact',
        steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        exceptionHandling: { id: 'handler' },
        transitions: [{ id: 'declared', from: 'a', to: 'c', condition: 'Declared condition' }],
      },
    ]);
    const [a, b, c, handler] = legacy!.nodes;
    const edges = drawingEdges(legacy!);
    expect(
      edges.map(({ source, target, kind, label }) => ({ source, target, kind, label })),
    ).toEqual([
      { source: a!.key, target: b!.key, kind: 'sequence', label: '' },
      { source: b!.key, target: c!.key, kind: 'sequence', label: '' },
      { source: a!.key, target: c!.key, kind: 'explicit', label: 'Declared condition' },
    ]);
    expect(edges.some(({ source, target }) => [source, target].includes(handler!.key))).toBe(false);
    expect(legacy!.transitions.map(({ id }) => id)).toEqual(['declared']);
  });

  it('lays out an explicit six-node decision in compact ranks with distinct branch lanes', () => {
    const transitions = [
      ['start', 'read', ''],
      ['read', 'decision', ''],
      ['decision', 'persist', 'Yes'],
      ['decision', 'remove', 'No'],
      ['persist', 'end', ''],
      ['remove', 'end', ''],
    ];
    const [target] = diagrams([
      {
        id: 'target',
        classification: 'developerIntent',
        nodes: ['start', 'read', 'decision', 'persist', 'remove', 'end'].map((id) => ({ id })),
        transitions: transitions.map(([from, to, condition], index) => ({
          id: 't' + index,
          from,
          to,
          condition,
        })),
      },
    ]);
    const edges = drawingEdges(target!);
    expect(edges.every(({ kind }) => kind === 'explicit')).toBe(true);
    expect(edges.filter(({ label }) => label).map(({ label }) => label)).toEqual(['Yes', 'No']);
    const positions = workflowPositions(target!, edges);
    const [start, read, decision, persist, remove, end] = target!.nodes.map(({ key }) =>
      positions.get(key)!,
    );
    expect(read!.y).toBeGreaterThan(start!.y);
    expect(decision!.y).toBeGreaterThan(read!.y);
    expect(persist!.y).toBe(remove!.y);
    expect(persist!.x).toBeLessThan(0);
    expect(remove!.x).toBeGreaterThan(0);
    expect(end!.x).toBe(0);
    expect(end!.y - start!.y).toBeLessThan(360);
    expect(remove!.x - persist!.x).toBeLessThan(230);
  });
});
