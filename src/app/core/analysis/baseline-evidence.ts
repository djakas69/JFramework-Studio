import { entries, textValue, type JsonNode, type LoadedModel } from '../model/json-model';
import { jsonPath, walkModel } from '../model/model-location';
import { validRange, type AnalysisDocument, type EvidenceRange } from './analysis-document';

function unique(node: JsonNode, key: string): JsonNode | undefined {
  const values = Array.from(entries(node)).filter((entry) => entry.key === key);
  return values.length === 1 ? values[0]?.node : undefined;
}

function readText(node: JsonNode, key: string): string | undefined {
  const property = unique(node, key);
  return property && textValue(property);
}

export function declaredBaseline(model: LoadedModel | null) {
  const metadata = model && unique(model.root, 'metadata');
  const baseline = metadata && unique(metadata, 'baseline');
  return baseline
    ? {
        id: readText(baseline, 'id'),
        filename: readText(baseline, 'filename'),
        sha256: readText(baseline, 'sha256'),
      }
    : null;
}

export function verifyBaseline(model: LoadedModel | null, analysis: AnalysisDocument | null) {
  const declared = declaredBaseline(model);
  const filenameMatch =
    declared?.filename && analysis ? declared.filename === analysis.file.name : null;
  const checksum = declared?.sha256;
  const state = !model
    ? 'no-model'
    : !analysis
      ? 'no-analysis'
      : !checksum || !/^[a-f0-9]{64}$/i.test(checksum)
        ? 'missing-checksum'
        : checksum.toLowerCase() === analysis.sha256
          ? 'match'
          : 'mismatch';
  return { state, declared, filenameMatch } as const;
}

export const baselineMessages = {
  'no-model': 'No model loaded',
  'no-analysis': 'No analysis artifact imported',
  'missing-checksum': 'Missing or invalid declared baseline checksum',
  match: 'Exact checksum match',
  mismatch: 'Checksum mismatch',
} as const;

export interface DeclaredEvidence {
  readonly path: string;
  readonly offset: number;
  readonly artifact: string | undefined;
  readonly range: EvidenceRange | null;
}

export function declaredEvidence(node: JsonNode, basePath: string): readonly DeclaredEvidence[] {
  const locators: DeclaredEvidence[] = [];
  for (const row of walkModel({ key: '$', node })) {
    if (row.node.type !== 'object') continue;
    const properties = Array.from(entries(row.node));
    if (
      !properties.some((property) => property.key === 'artifact') ||
      !properties.some((property) => property.key === 'lines')
    )
      continue;
    const lines = unique(row.node, 'lines');
    const [start, end] = lines?.children ?? [];
    const range =
      lines?.type === 'array' &&
      lines.children?.length === 2 &&
      typeof start?.value === 'number' &&
      typeof end?.value === 'number'
        ? { start: start.value, end: end.value }
        : null;
    locators.push({
      path: basePath + jsonPath(row).slice(1),
      offset: row.node.offset,
      artifact: readText(row.node, 'artifact'),
      range,
    });
  }
  return locators;
}

export function evidenceStatus(
  locator: DeclaredEvidence,
  verification: ReturnType<typeof verifyBaseline>,
  analysis: AnalysisDocument | null,
): { readonly message: string; readonly navigable: boolean } {
  const { range, artifact } = locator;
  const { declared, state } = verification;
  if (!range || !validRange(range) || !artifact)
    return { message: 'Invalid or ambiguous evidence locator.', navigable: false };
  if (!declared || (artifact !== declared.id && artifact !== declared.filename)) {
    return {
      message: 'This locator does not identify the model’s declared baseline.',
      navigable: false,
    };
  }
  if (state !== 'match') return { message: baselineMessages[state], navigable: false };
  return analysis && validRange(range, analysis.lineStarts.length)
    ? { message: 'Artifact verified by checksum.', navigable: true }
    : { message: 'Evidence range is outside the verified artifact.', navigable: false };
}
