import { visit } from 'jsonc-parser';
import {
  evidenceText,
  lineIndex,
  validRange,
  type AnalysisDocument,
} from '../analysis/analysis-document';
import {
  compatibleArtifact,
  type ArtifactIdentity,
  type EvidenceSelection,
} from '../evidence-package/evidence-selection';
import { scopeFields, scopeLists, type FeatureScope } from '../evidence-package/feature-scope';
import { packageVersion } from '../evidence-package/package-export';
import { evidencePlan, type SelectionMapping } from '../evidence-package/package-plan';
import { sha256 } from '../sha256';

export interface EvidenceBlock {
  readonly id: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly text: string;
}

export interface ImportedEvidencePackage {
  readonly packageType: 'jframework-feature-evidence';
  readonly formatVersion: typeof packageVersion;
  readonly featureScope: FeatureScope;
  readonly baselineArtifact: ArtifactIdentity;
  readonly evidenceSelections: readonly EvidenceSelection[];
  readonly selectionMappings: readonly SelectionMapping[];
  readonly content: readonly EvidenceBlock[];
}

export interface EvidencePackageSnapshot {
  readonly filename: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly data: ImportedEvidencePackage;
  readonly uniqueLines: number;
  readonly warnings: readonly string[];
}

type ImportResult = { readonly snapshot: EvidencePackageSnapshot } | { readonly error: string };

export type SourceVerification =
  'unavailable' | 'different-report' | 'content-mismatch' | 'verified';

type JsonObject = Record<string, unknown>;
const object = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const nonblank = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const checksum = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function validateScope(value: unknown): value is FeatureScope {
  return (
    object(value) &&
    scopeFields.every(([key]) => typeof value[key] === 'string') &&
    ['identifier', 'name', 'objective'].every((key) => nonblank(value[key])) &&
    scopeLists.every(
      ([key]) => Array.isArray(value[key]) && value[key].every((item) => typeof item === 'string'),
    )
  );
}

function validateArtifact(value: unknown): value is ArtifactIdentity {
  return (
    object(value) &&
    nonblank(value['filename']) &&
    checksum(value['sha256']) &&
    positive(value['byteSize']) &&
    positive(value['lineCount'])
  );
}

function validateSelection(value: unknown, artifact: ArtifactIdentity): value is EvidenceSelection {
  if (!object(value)) return false;
  const locator = value['locator'];
  return (
    nonblank(value['id']) &&
    nonblank(value['label']) &&
    nonblank(value['reason']) &&
    ['category', 'symbolId'].every((key) => !(key in value) || typeof value[key] === 'string') &&
    object(locator) &&
    nonblank(locator['filename']) &&
    locator['sha256'] === artifact.sha256 &&
    positive(locator['startLine']) &&
    positive(locator['endLine']) &&
    validRange({ start: locator['startLine'], end: locator['endLine'] }, artifact.lineCount)
  );
}

function validateBlock(value: unknown, lineCount: number): value is EvidenceBlock {
  if (!object(value)) return false;
  const { id, startLine, endLine, text } = value;
  if (
    !nonblank(id) ||
    !positive(startLine) ||
    !positive(endLine) ||
    !validRange({ start: startLine, end: endLine }, lineCount) ||
    typeof text !== 'string' ||
    !text.length
  )
    return false;

  // A nonterminal slice includes the original separator after its last line.
  const nonterminal = endLine < lineCount;
  if (nonterminal && !/[\r\n]$/.test(text)) return false;
  return lineIndex(text).length - Number(nonterminal) === endLine - startLine + 1;
}

function readPackage(raw: unknown) {
  if (!object(raw) || raw['packageType'] !== 'jframework-feature-evidence')
    throw new Error('Choose a JFramework Feature Evidence Package JSON file.');
  if (raw['formatVersion'] !== packageVersion)
    throw new Error('Unsupported evidence package format version. Studio supports version 0.1.');
  const { featureScope, baselineArtifact, evidenceSelections, content, selectionMappings } = raw;
  if (!validateScope(featureScope))
    throw new Error('Feature scope is incomplete or has invalid fields or lists.');
  if (!validateArtifact(baselineArtifact))
    throw new Error(
      'The declared baseline artifact requires a filename, SHA-256, byte size and line count.',
    );
  if (!Array.isArray(evidenceSelections) || !evidenceSelections.length)
    throw new Error('The package must contain at least one evidence selection.');

  const selections = new Map<string, EvidenceSelection>();
  for (const [index, item] of evidenceSelections.entries()) {
    if (!validateSelection(item, baselineArtifact))
      throw new Error(
        `Evidence selection ${index + 1} has an invalid ID, label, reason or original locator.`,
      );
    if (selections.has(item.id)) throw new Error(`Duplicate evidence ID: ${item.id}.`);
    selections.set(item.id, item);
  }

  if (!Array.isArray(content) || !content.length)
    throw new Error('The package has no evidence content blocks.');
  const blocks = new Map<string, EvidenceBlock>();
  let previous: EvidenceBlock | undefined;
  let contentLines = 0;
  for (const [index, block] of content.entries()) {
    if (!validateBlock(block, baselineArtifact.lineCount))
      throw new Error(`Content block ${index + 1} has invalid coordinates, text or line count.`);
    if (blocks.has(block.id)) throw new Error(`Duplicate content block ID: ${block.id}.`);
    if (previous && block.startLine <= previous.endLine)
      throw new Error('Content blocks must be source-ordered and non-overlapping.');
    if (
      previous &&
      block.startLine === previous.endLine + 1 &&
      previous.text.endsWith('\r') &&
      block.text.startsWith('\n')
    )
      throw new Error('Adjacent content blocks split an original CRLF separator.');
    previous = block;
    contentLines += block.endLine - block.startLine + 1;
    blocks.set(block.id, block);
  }

  if (!Array.isArray(selectionMappings)) throw new Error('The package has no selection mappings.');
  const mapped = new Set<string>();
  for (const [index, mapping] of selectionMappings.entries()) {
    if (!object(mapping)) throw new Error(`Selection mapping ${index + 1} is invalid.`);
    const { evidenceId, contentId, startLineInContent, endLineInContent } = mapping;
    const selection = typeof evidenceId === 'string' ? selections.get(evidenceId) : undefined;
    const block = typeof contentId === 'string' ? blocks.get(contentId) : undefined;
    if (!selection || !block || mapped.has(selection.id))
      throw new Error(`Selection mapping ${index + 1} is duplicate or has a dangling reference.`);

    const { startLine, endLine } = selection.locator;
    if (
      startLine < block.startLine ||
      endLine > block.endLine ||
      startLineInContent !== startLine - block.startLine + 1 ||
      endLineInContent !== endLine - block.startLine + 1
    )
      throw new Error(`Selection mapping for ${selection.id} disagrees with its original locator.`);
    if (startLine === baselineArtifact.lineCount && /[\r\n]$/.test(block.text))
      throw new Error(
        `Selection ${selection.id} contains no original text at the end of the report.`,
      );
    mapped.add(selection.id);
  }
  if (mapped.size !== selections.size)
    throw new Error('One or more evidence selections have no mapping.');

  // Every selection is contained in its mapped block. Equal counts then prove
  // equality of the selection union and disjoint block ranges without expanding lines.
  const plan = evidencePlan([...selections.values()], baselineArtifact);
  if (contentLines !== plan.uniqueLines)
    throw new Error('Content blocks include lines outside the selected ranges.');

  const warnings: string[] = [];
  if (plan.overlapLines)
    warnings.push('Overlapping selections retain their own IDs and share the original content.');
  if (object(raw['validationSummary']) && raw['validationSummary']['errors'] !== 0)
    warnings.push(
      'The imported validation summary does not report zero errors. Review its original findings separately.',
    );

  // Keep the entire validated JSON object, including supplied metadata not interpreted by Studio.
  freezeJson(raw);
  return {
    data: raw as unknown as ImportedEvidencePackage,
    uniqueLines: plan.uniqueLines,
    warnings: Object.freeze(warnings),
  };
}

function freezeJson(root: JsonObject): void {
  const pending: object[] = [root];
  while (pending.length) {
    const node = pending.pop()!;
    for (const value of Object.values(node)) {
      if (typeof value === 'number' && !Number.isFinite(value))
        throw new Error('The package contains a JSON number outside the supported numeric range.');
      if (value !== null && typeof value === 'object') pending.push(value);
    }
    Object.freeze(node);
  }
}

function parsePackage(text: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The evidence package is not valid JSON.');
  }
  const keys: Set<string>[] = [];
  visit(text, {
    onObjectBegin: () => {
      keys.push(new Set());
    },
    onObjectEnd: () => {
      keys.pop();
    },
    onObjectProperty: (name) => {
      const current = keys.at(-1)!;
      if (current.has(name)) throw new Error(`The package has a duplicate JSON property: ${name}.`);
      current.add(name);
    },
  });
  return parsed;
}

export async function importEvidencePackage(blob: Blob, filename: string): Promise<ImportResult> {
  try {
    const bytes = await blob.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return { error: 'The evidence package must be valid UTF-8.' };
    }
    const result = readPackage(parsePackage(text));
    return {
      snapshot: Object.freeze({
        ...result,
        filename,
        byteSize: bytes.byteLength,
        sha256: await sha256(bytes),
      }),
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'The evidence package could not be read.',
    };
  }
}

export function verifyPackageSource(
  snapshot: EvidencePackageSnapshot,
  document: AnalysisDocument | null,
): SourceVerification {
  if (!document) return 'unavailable';
  if (!compatibleArtifact(snapshot.data.baselineArtifact, document)) return 'different-report';
  return snapshot.data.content.every(
    (block) =>
      block.text === evidenceText(document, { start: block.startLine, end: block.endLine }),
  )
    ? 'verified'
    : 'content-mismatch';
}
