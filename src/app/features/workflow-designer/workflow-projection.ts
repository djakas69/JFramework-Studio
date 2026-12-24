import { entries, type JsonNode, type LoadedModel } from '../../core/model/json-model';
import { jsonPath, walkModel } from '../../core/model/model-location';
import { modelProperty, workflowText } from '../../core/model/workflow-model';

export interface DiagramNode {
  readonly key: string;
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly description: string;
  readonly source?: JsonNode;
  readonly sourcePath?: string;
}

export interface DiagramTransition {
  readonly key: string;
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly condition: string;
  readonly source?: JsonNode;
  readonly sourcePath?: string;
}

export interface WorkflowDiagram {
  readonly nodes: readonly DiagramNode[];
  readonly transitions: readonly DiagramTransition[];
  readonly activityOrder?: readonly (string | null)[];
}

export function projectWorkflows(model: LoadedModel) {
  const sections = [
    { owner: model.root, path: '$', historical: false },
    { owner: modelProperty(model.root, 'legacyModel'), path: '$["legacyModel"]', historical: true },
  ];
  return sections.flatMap(({ owner, path, historical }) => {
    const behaviour = modelProperty(owner, 'behaviourModel');
    const workflows = modelProperty(behaviour, 'workflows');
    if (workflows?.type !== 'array') return [];
    return [...entries(workflows)]
      .filter(({ node }) => node.type === 'object')
      .map(({ key, node }) => {
        const workflowPath = path + '["behaviourModel"]["workflows"][' + key + ']';
        const sourcePaths = new Map(
          Array.from(walkModel({ key: '$', node }), (row) => [
            row.node.offset,
            workflowPath + jsonPath(row).slice(1),
          ]),
        );
        const classification = workflowText(node, 'classification');
        const target = !historical && classification === 'developerIntent';
        const collections = target
          ? ['nodes', 'steps', 'operations']
          : ['steps', 'operations', 'nodes'];
        const activities = collections
          .map((name) => modelProperty(node, name))
          .find((value) => value?.type === 'array');
        const handlers = [...entries(node)].filter(
          ({ key }) =>
            key === 'exceptionHandling' ||
            key === 'onUnhandledException' ||
            key === 'exceptionHandlers',
        );
        const items = [
          ...(activities
            ? [...entries(activities)].map(({ node: item }) => ({ item, fallback: 'activity' }))
            : []),
          ...handlers.flatMap(({ node: item }) =>
            (item.type === 'array' ? [...entries(item)].map(({ node }) => node) : [item]).map(
              (item) => ({ item, fallback: 'exception' }),
            ),
          ),
        ];
        const nodes = items.map(({ item, fallback }, index): DiagramNode => ({
          key: String(item.offset),
          id: workflowText(item, 'id') || workflowText(item, 'originalId'),
          name:
            workflowText(item, 'name') ||
            workflowText(item, 'label') ||
            (fallback === 'exception' ? 'Exception handling' : 'Activity ' + (index + 1)),
          kind: workflowText(item, 'kind') || fallback,
          description:
            workflowText(item, 'description') || (typeof item.value === 'string' ? item.value : ''),
          source: item,
          sourcePath: sourcePaths.get(item.offset),
        }));
        const transitionList = modelProperty(node, 'transitions');
        const transitions = (
          transitionList?.type === 'array' ? [...entries(transitionList)] : []
        ).map(({ node: item }): DiagramTransition => ({
          key: String(item.offset),
          id: workflowText(item, 'id'),
          from: workflowText(item, 'from'),
          to: workflowText(item, 'to'),
          condition: workflowText(item, 'condition'),
          source: item,
          sourcePath: sourcePaths.get(item.offset),
        }));
        return {
          node,
          path: workflowPath,
          id: workflowText(node, 'id') || workflowText(node, 'originalId'),
          name: workflowText(node, 'name') || 'Workflow ' + (Number(key) + 1),
          description: workflowText(node, 'description'),
          classification,
          target,
          observed:
            historical ||
            /^(observedSourceFact|sourceFact|legacyObservation)$/i.test(classification),
          ordered: !target && activities !== undefined,
          declarations: [...entries(node)].filter(({ key }) =>
            ['sequence', 'branches', 'conditionalBranches', 'fallbacks'].includes(String(key)),
          ),
          nodes,
          transitions,
          activityOrder:
            !target && activities
              ? nodes
                  .slice(0, activities.children?.length ?? 0)
                  .map((item) => (item.kind === 'exception' ? null : item.key))
              : undefined,
        };
      });
  });
}

export function diagramEndpoints(diagram: WorkflowDiagram) {
  const keys = new Map<string, string | null>();
  for (const node of diagram.nodes) {
    if (node.id) keys.set(node.id, keys.has(node.id) ? null : node.key);
  }
  return keys;
}
