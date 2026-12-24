import { describe, expect, it } from 'vitest';
import { inspectModel } from './model-import';
import { buildSemanticIndex } from './semantic-index';
import {
  nextWorkflowId,
  readTargetWorkflow,
  validateTargetWorkflow,
  type TargetWorkflow,
} from './workflow-model';

const workflow: TargetWorkflow = {
  id: 'WF-002',
  name: 'Target workflow',
  description: '',
  businessRuleIds: ['RULE-1'],
  nodes: [
    { id: 'start', kind: 'start', name: 'Start', description: '' },
    { id: 'choice', kind: 'decision', name: 'Choose', description: '' },
    { id: 'do', kind: 'activity', name: 'Act', description: '' },
    { id: 'end', kind: 'end', name: 'End', description: '' },
  ],
  transitions: [
    { id: 'a', from: 'start', to: 'choice', condition: '' },
    { id: 'yes', from: 'choice', to: 'do', condition: 'Yes' },
    { id: 'no', from: 'choice', to: 'end', condition: 'No' },
    { id: 'done', from: 'do', to: 'end', condition: '' },
  ],
};
const validate = (target: TargetWorkflow) =>
  validateTargetWorkflow(target, new Set(['WF-001']), new Set(['RULE-1']));

describe('target workflow contract', () => {
  it('resolves transition endpoints only within their declared workflow', () => {
    const text = JSON.stringify({
      behaviourModel: {
        workflows: [
          workflow,
          {
            id: 'WF-003',
            nodes: [{ id: 'other-start' }],
            transitions: [{ id: 'cross-workflow', from: 'other-start', to: 'end' }],
          },
        ],
      },
    });
    const result = inspectModel(
      { name: 'workflow.json', size: text.length, lastModified: 0 },
      text,
    );
    if ('issues' in result) throw new Error('Expected the model to parse.');
    const index = buildSemanticIndex(result.model);
    const transition = index.elements.find(({ identifier }) => identifier === 'cross-workflow')!;
    expect(
      index.outgoing(transition).map(({ property, resolution }) => [property, resolution]),
    ).toEqual([
      ['from', 'resolved'],
      ['to', 'unresolved'],
    ]);
  });

  it('accepts an explicit acyclic branch and generates unoccupied IDs', () => {
    expect(validate(readTargetWorkflow(workflow))).toEqual([]);
    expect(nextWorkflowId('WF-', new Set(['WF-001', 'WF-002']))).toBe('WF-003');
  });

  it('rejects duplicate IDs, unresolved rules and missing endpoints', () => {
    const findings = validate({
      ...workflow,
      id: 'WF-001',
      businessRuleIds: ['missing'],
      transitions: [
        ...workflow.transitions,
        { id: 'done', from: 'choice', to: 'missing', condition: 'Other' },
      ],
    });
    expect(findings).toEqual(
      expect.arrayContaining([
        'Invalid or duplicate identifier · WF-001',
        'Invalid or duplicate identifier · done',
        'Unresolved business rule · missing',
        'Missing transition endpoint · done',
      ]),
    );
  });

  it('rejects unreachable nodes, cycles, ambiguous decisions and broken start or end structure', () => {
    const findings = validate({
      ...workflow,
      nodes: [...workflow.nodes, { id: 'other', kind: 'start', name: 'Other', description: '' }],
      transitions: [
        ...workflow.transitions
          .slice(0, 3)
          .map((edge) => (edge.id === 'no' ? { ...edge, condition: ' yes ' } : edge)),
        { id: 'revisit', from: 'do', to: 'choice', condition: '' },
        { id: 'after-end', from: 'end', to: 'start', condition: '' },
      ],
    });
    expect(findings).toEqual(
      expect.arrayContaining([
        'Use exactly one Start and one End.',
        'Start cannot have incoming transitions.',
        'End cannot have outgoing transitions.',
        'Choose needs at least two distinct, explicit branch conditions.',
        'Workflow transitions must be acyclic.',
      ]),
    );
    expect(
      validate({
        ...workflow,
        nodes: [
          ...workflow.nodes,
          { id: 'isolated', kind: 'activity', name: 'Isolated', description: '' },
        ],
      }),
    ).toContain('Unreachable from Start · Isolated');
  });
});
