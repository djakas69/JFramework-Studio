import type { ModelElement } from '../../../core/model/element-index';
import { entries, rawValue, type LoadedModel } from '../../../core/model/json-model';

export const changeTypes = [
  { id: 'modify-property', label: 'Modify Property' },
  { id: 'modify-behavior', label: 'Modify Behavior' },
  { id: 'modify-rule', label: 'Modify Business Rule' },
  { id: 'modify-contract', label: 'Modify Contract' },
  { id: 'rename', label: 'Rename Identifier' },
  { id: 'remove', label: 'Remove Element' },
] as const;

export interface ProposalDraft {
  readonly type: (typeof changeTypes)[number]['id'];
  readonly propertyOffset: number | null;
  readonly proposedValue: string;
  readonly description: string;
  readonly depth: number;
  readonly maxNodes: number;
  readonly maxEdges: number;
}

export const initialDraft: ProposalDraft = {
  type: 'modify-property',
  propertyOffset: null,
  proposedValue: '',
  description: '',
  depth: 2,
  maxNodes: 40,
  maxEdges: 80,
};

export function proposalProperties(model: LoadedModel, element: ModelElement) {
  return Array.from(entries(element.node)).flatMap(({ key, node }) =>
    typeof key === 'string' && key !== 'id' && key !== 'originalId'
      ? [
          {
            key,
            offset: node.offset,
            path: element.path + `[${JSON.stringify(key)}]`,
            current: rawValue(model, node),
          },
        ]
      : [],
  );
}

export interface ChangeProposal extends ProposalDraft {
  readonly element: ModelElement;
  readonly property?: ReturnType<typeof proposalProperties>[number];
  readonly currentValue?: string;
}

export function createProposal(
  model: LoadedModel,
  element: ModelElement,
  draft: ProposalDraft,
): { readonly proposal: ChangeProposal } | { readonly error: string } {
  if (
    !Number.isInteger(draft.depth) ||
    draft.depth < 1 ||
    draft.depth > 5 ||
    ![15, 40, 80].includes(draft.maxNodes) ||
    ![30, 80, 160].includes(draft.maxEdges)
  ) {
    return { error: 'Choose a supported depth and analysis limit.' };
  }
  if (draft.type === 'remove' && element.node === model.root) {
    return {
      error: 'Choose an element within the model. Removing the model root has no valid snapshot.',
    };
  }
  if (draft.type === 'rename') {
    if (!draft.proposedValue.trim()) return { error: 'Enter a non-blank identifier.' };
    if (draft.proposedValue === element.identifier)
      return { error: 'Enter an identifier different from the current value.' };
    return { proposal: { ...draft, element, currentValue: element.identifier } };
  }
  if (draft.type === 'modify-property') {
    const property = proposalProperties(model, element).find(
      (item) => item.offset === draft.propertyOffset,
    );
    if (!property) return { error: 'Choose an existing property to review.' };
    try {
      JSON.parse(draft.proposedValue);
    } catch {
      return { error: 'Enter a valid JSON value. Use quotes for a JSON string.' };
    }
    return { proposal: { ...draft, element, property, currentValue: property.current } };
  }
  return { proposal: { ...draft, element } };
}
