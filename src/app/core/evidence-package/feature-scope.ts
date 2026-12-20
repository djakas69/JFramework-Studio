import { entries, rawValue, textValue, type JsonNode, type LoadedModel } from '../model/json-model';

export const scopeFields = [
  ['identifier', 'Feature identifier'],
  ['name', 'Feature name'],
  ['description', 'Feature description'],
  ['objective', 'Objective'],
  ['sourceTechnology', 'Source technology'],
  ['targetTechnology', 'Target technology'],
] as const;
export const scopeLists = [
  ['included', 'Included functionality'],
  ['excluded', 'Excluded functionality'],
  ['mocked', 'Mocked functionality'],
  ['limitations', 'Known limitations'],
  ['openQuestions', 'Open questions'],
  ['developerNotes', 'Developer notes'],
] as const;
export type ScopeField = (typeof scopeFields)[number][0];
export type ScopeList = (typeof scopeLists)[number][0];
export type FeatureScope = Readonly<
  Record<ScopeField, string> & Record<ScopeList, readonly string[]>
>;

export const emptyScope: FeatureScope = {
  identifier: '',
  name: '',
  description: '',
  objective: '',
  sourceTechnology: '',
  targetTechnology: '',
  included: [],
  excluded: [],
  mocked: [],
  limitations: [],
  openQuestions: [],
  developerNotes: [],
};

function property(node: JsonNode | undefined, key: string): JsonNode | undefined {
  const values = node ? Array.from(entries(node)).filter((entry) => entry.key === key) : [];
  return values.length === 1 ? values[0]?.node : undefined;
}

export function modelScopeSeed(model: LoadedModel | null): Partial<FeatureScope> | null {
  if (!model) return null;
  const metadata = property(model.root, 'metadata');
  const scope = property(model.root, 'featureScope');
  const feature = property(metadata, 'feature');
  const source = property(metadata, 'sourceTechnology');
  const target = property(metadata, 'targetTechnology');
  const descriptions = property(metadata, 'description');
  const list = (name: string) => {
    const node = property(scope, name);
    return node?.type === 'array'
      ? [...entries(node)].flatMap(({ node: item }) =>
          typeof item.value === 'string' && item.value.trim() ? [item.value] : [],
        )
      : [];
  };
  return {
    name: feature ? (textValue(feature) ?? '') : '',
    description: descriptions ? (textValue(descriptions) ?? '') : '',
    sourceTechnology: source ? (textValue(source) ?? '') : '',
    targetTechnology: target
      ? (textValue(target) ?? (target.type === 'object' ? rawValue(model, target) : ''))
      : '',
    included: list('included'),
    excluded: list('excluded'),
    mocked: list('mock'),
  };
}
