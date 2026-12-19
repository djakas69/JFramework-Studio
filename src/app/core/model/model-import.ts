import { parseTree, type ParseError } from 'jsonc-parser';
import {
  entries,
  type JsonNode,
  type LoadedModel,
  type ModelFile,
  type ModelIssue,
} from './json-model';

const metadataLabels = new Map([
  ['applicationName', 'Application name'],
  ['feature', 'Feature'],
  ['modelVersion', 'Model version'],
  ['description', 'Description'],
  ['sourceTechnology', 'Source technology'],
  ['targetTechnology', 'Target technology'],
  ['status', 'Model status'],
]);

const recognizedSections = new Set([
  'featureScope',
  'useCaseModel',
  'conceptualModel',
  'architectureModel',
  'dataModel',
  'userInterfaceModel',
  'stateModel',
  'behaviourModel',
  'businessRules',
  'externalContracts',
  'developerIntent',
  'technicalFindings',
  'functionalVerificationModel',
  'traceability',
  'interpretationPolicy',
  'legacyModel',
  'sessionPolicy',
  'runtimeEvidence',
  'openQuestions',
  'consistencyReview',
  'implementationReadiness',
]);

export type ImportResult =
  { readonly model: LoadedModel } | { readonly issues: readonly ModelIssue[] };

function failure(message: string): ImportResult {
  return { issues: [{ severity: 'error', message }] };
}

function freezeTree(root: JsonNode): boolean {
  const stack = [root];
  let duplicateKeys = false;
  while (stack.length) {
    const node = stack.pop()!;
    if (node.type === 'object' && !duplicateKeys) {
      const keys = new Set<string | number>();
      for (const entry of entries(node)) {
        if (keys.has(entry.key)) duplicateKeys = true;
        keys.add(entry.key);
      }
    }
    for (const child of node.children ?? []) stack.push(child);
    Object.freeze(node.children);
    Object.freeze(node);
  }
  return duplicateKeys;
}

export function inspectModel(file: ModelFile, text: string): ImportResult {
  const offset = text.startsWith('\uFEFF') ? 1 : 0;
  const content = text.slice(offset);
  if (!content.trim()) return failure('The file is empty. Choose a JSON file with a model object.');

  const errors: ParseError[] = [];
  let root: JsonNode | undefined;
  try {
    root = parseTree(content, errors, { disallowComments: true, allowTrailingComma: false });
  } catch {
    return failure('The JSON could not be parsed. The document may be nested too deeply.');
  }

  if (errors.length || !root) {
    const lines = content.slice(0, errors[0]?.offset ?? 0).split(/\r\n|\r|\n/);
    const column = (lines.at(-1)?.length ?? 0) + 1;
    return failure(
      `Invalid JSON at line ${lines.length}, column ${column}. Check the JSON syntax.`,
    );
  }
  if (root.type !== 'object') {
    return failure('The model must have a JSON object at the root.');
  }

  const sections = Array.from(entries(root));
  const metadata = sections
    .filter(({ key, node }) => key === 'metadata' && node.type === 'object')
    .flatMap(({ node }) => Array.from(entries(node)))
    .flatMap(({ key, node }) => {
      const label = typeof key === 'string' ? metadataLabels.get(key) : undefined;
      const structuredTechnology =
        (key === 'sourceTechnology' || key === 'targetTechnology') &&
        (node.type === 'object' || node.type === 'array');
      const available =
        (typeof node.value === 'string' && node.value.trim()) ||
        (key === 'modelVersion' && node.type === 'number') ||
        structuredTechnology;
      return label && available ? [{ label, node }] : [];
    });

  const issues: ModelIssue[] = [];
  if (!metadata.length) {
    issues.push({ severity: 'warning', message: 'No identifiable model metadata was found.' });
  }
  const knownSections = sections.filter(
    ({ key }) => typeof key === 'string' && recognizedSections.has(key),
  );
  if (!knownSections.length) {
    issues.push({
      severity: 'warning',
      message:
        'No recognized JFramework sections were found. You can still inspect the JSON structure.',
    });
  }
  if (knownSections.some(({ node }) => node.type !== 'object' && node.type !== 'array')) {
    issues.push({
      severity: 'warning',
      message: 'A recognized section contains a scalar value. Review its structure in Explorer.',
    });
  }
  if (freezeTree(root)) {
    issues.push({
      severity: 'warning',
      message:
        'The JSON contains repeated property names. All occurrences are available in the Explorer and Raw JSON views.',
    });
  }
  return { model: { file, text, root, offset, metadata, issues } };
}
