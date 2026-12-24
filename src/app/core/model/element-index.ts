import { declaredRevision, entries, textValue, type JsonNode } from './json-model';
import { jsonPath, locationSegments, schemaPath, type JsonRow } from './model-location';

const categories = new Map([
  ['metadata/baseline', 'Source baseline'],
  ['useCaseModel/*', 'Use case'],
  ['conceptualModel/*', 'Concept'],
  ['architectureModel/*', 'Architecture component'],
  ['userInterfaceModel/screens/*', 'Screen'],
  ['userInterfaceModel/screens/*/components/*', 'UI component'],
  ['userInterfaceModel/actions/*', 'UI action'],
  ['behaviourModel/workflows/*', 'Workflow'],
  ['behaviourModel/workflows/*/operations/*', 'Workflow operation'],
  ['behaviourModel/workflows/*/nodes/*', 'Workflow node'],
  ['behaviourModel/workflows/*/transitions/*', 'Workflow transition'],
  ['businessRules/*', 'Business rule'],
  ['externalContracts/services/*', 'Service contract'],
  ['developerIntent/proposals/*', 'Intent proposal'],
  ['developerIntent/decisions/*', 'Developer decision'],
  ['technicalFindings/*', 'Technical finding'],
  ['functionalVerificationModel/tests/*', 'Verification test'],
  ['functionalVerificationModel/scenarios/*', 'Verification test'],
  ['runtimeEvidence/providerTransportTests/*', 'Transport evidence'],
  ['openQuestions/*', 'Open question'],
]);

export type ElementContext = 'current' | 'historical';
export type IdentityProperty = 'id' | 'originalId';

export interface ElementLabel {
  readonly identifier: string;
  readonly identityProperty: IdentityProperty;
  readonly identityOffset: number;
  readonly name: string | undefined;
}

export interface ModelElement extends ElementLabel {
  readonly node: JsonNode;
  readonly section: string;
  readonly category: string;
  readonly context: ElementContext;
  readonly revision?: number;
  readonly path: string;
  readonly identityPath: string;
  readonly description: string | undefined;
  readonly status: { readonly property: string; readonly value: string } | undefined;
}

export interface IdentityDiagnostic {
  readonly kind: 'repeated-current' | 'repeated-historical' | 'historical-reuse';
  readonly elements: readonly ModelElement[];
}

export function elementLabels(node: JsonNode): readonly ElementLabel[] {
  const identities: Omit<ElementLabel, 'name'>[] = [];
  const labels = new Map<string, string>();
  for (const { key, node: property } of entries(node)) {
    const value = textValue(property);
    if (typeof key !== 'string' || value === undefined) continue;
    if (key === 'id' || key === 'originalId') {
      identities.push({
        identifier: value,
        identityProperty: key,
        identityOffset: property.offset,
      });
    } else if (['name', 'sourceName', 'label'].includes(key) && !labels.has(key)) {
      labels.set(key, value);
    }
  }
  const name = labels.get('name') ?? labels.get('sourceName') ?? labels.get('label');
  return identities.map((identity) => ({ ...identity, name }));
}

export function indexElements(rows: readonly JsonRow[]) {
  const elements: ModelElement[] = [];
  const byObject = new Map<number, readonly ModelElement[]>();
  const byIdentifier = new Map<string, ModelElement[]>();
  const diagnostics: IdentityDiagnostic[] = [];
  for (const row of rows) {
    if (row.node.type !== 'object') continue;
    const identities = elementLabels(row.node);
    if (!identities.length) continue;
    const segments = locationSegments(row);
    const section = String(segments[0] ?? '(root)');
    const legacy = segments[0] === 'legacyModel';
    const category =
      categories.get(schemaPath(legacy ? segments.slice(1) : segments)) ?? 'Other element';
    const details = new Map<string, string>();
    for (const { key, node } of entries(row.node)) {
      const value = textValue(node);
      if (typeof key === 'string' && value !== undefined && !details.has(key))
        details.set(key, value);
    }
    const description = [
      'description',
      'statement',
      'meaning',
      'responsibility',
      'scenario',
      'change',
      'remaining',
      'conclusion',
    ]
      .map((key) => details.get(key))
      .find((value) => value !== undefined);
    const statusProperty = ['status', 'targetStatus', 'targetProtocolStatus'].find((key) =>
      details.has(key),
    );
    const status =
      statusProperty === undefined
        ? undefined
        : { property: statusProperty, value: details.get(statusProperty)! };
    const path = jsonPath(row);
    const revision = category === 'Developer decision' ? declaredRevision(row.node) : undefined;
    const group = identities.map(
      (identity) =>
        ({
          ...identity,
          node: row.node,
          section,
          category,
          revision,
          name:
            identity.name ?? (category === 'Developer decision' ? details.get('title') : undefined),
          context: legacy || identity.identityProperty === 'originalId' ? 'historical' : 'current',
          path,
          identityPath: path + `[${JSON.stringify(identity.identityProperty)}]`,
          description,
          status,
        }) satisfies ModelElement,
    );
    byObject.set(row.node.offset, group);
    for (const element of group) {
      elements.push(element);
      const matches = byIdentifier.get(element.identifier);
      if (matches) matches.push(element);
      else byIdentifier.set(element.identifier, [element]);
    }
  }

  for (const matches of byIdentifier.values()) {
    if (matches.length < 2) continue;
    const scopes = new Map<string, ModelElement[]>();
    for (const element of matches) {
      const scope =
        element.category === 'Other element'
          ? 'section:' + element.section
          : 'category:' + element.category;
      const group = scopes.get(scope);
      if (group) group.push(element);
      else scopes.set(scope, [element]);
    }
    for (const group of scopes.values()) {
      const current = group.filter((element) => element.context === 'current');
      const historical = group.filter((element) => element.context === 'historical');
      if (current.length > 1) diagnostics.push({ kind: 'repeated-current', elements: current });
      if (historical.length > 1)
        diagnostics.push({ kind: 'repeated-historical', elements: historical });
      if (current.length && historical.length)
        diagnostics.push({ kind: 'historical-reuse', elements: group });
    }
  }
  return { elements, byObject, byIdentifier, diagnostics };
}

export interface ElementFilters {
  readonly query: string;
  readonly section: string | null;
  readonly category: string | null;
  readonly status: string | null;
  readonly context: string | null;
}

export function filterElements(elements: readonly ModelElement[], filters: ElementFilters) {
  const query = filters.query.trim().toLowerCase();
  return elements.filter(
    (element) =>
      (filters.section === null || filters.section === element.section) &&
      (filters.category === null || filters.category === element.category) &&
      (filters.status === null || filters.status === element.status?.value) &&
      (filters.context === null || filters.context === element.context) &&
      (!query ||
        [element.identifier, element.name, element.description].some((value) =>
          value?.toLowerCase().includes(query),
        )),
  );
}
