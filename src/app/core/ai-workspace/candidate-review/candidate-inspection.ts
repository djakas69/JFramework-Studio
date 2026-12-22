import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { entries, type LoadedModel } from '../../model/json-model';
import { inspectModel } from '../../model/model-import';
import { locationSegments, walkModel, type JsonRow } from '../../model/model-location';
import { buildSemanticIndex, type SemanticIndex } from '../../model/semantic-index';
import type { JsonArtifact } from '../artifact-json';

export interface CandidateInspection {
  readonly model: LoadedModel;
  readonly semantic: SemanticIndex;
  readonly rowsByOffset: ReadonlyMap<number, JsonRow>;
  readonly identifiersByOffset: ReadonlyMap<number, readonly string[]>;
  readonly offsetsByIdentifier: ReadonlyMap<string, ReadonlySet<number>>;
}

export function inspectCandidate(artifact: JsonArtifact, key = 'candidateModel'): CandidateInspection {
  const root = parseTree(artifact.text);
  const candidate = root && findNodeAtLocation(root, [key]);
  if (!candidate || candidate.type !== 'object')
    throw new Error('Candidate Model must be a JSON object.');
  const text = artifact.text.slice(candidate.offset, candidate.offset + candidate.length);
  const inspected = inspectModel(
    {
      name: artifact.filename,
      size: new TextEncoder().encode(text).byteLength,
      lastModified: 0,
    },
    text,
  );
  if ('issues' in inspected)
    throw new Error(inspected.issues[0]?.message ?? 'Candidate Model could not be inspected.');

  const model = Object.freeze(inspected.model);
  const semantic = buildSemanticIndex(model);
  const rowsByOffset = new Map(
    Array.from(walkModel({ key: '$', node: model.root }), (row) => [row.node.offset, row] as const),
  );
  const declared = new Map<number, string[]>();
  const offsetsByIdentifier = new Map<string, Set<number>>();
  for (const element of semantic.elements) {
    const identifiers = declared.get(element.node.offset) ?? [];
    identifiers.push(element.identifier);
    declared.set(element.node.offset, identifiers);
    const offsets = offsetsByIdentifier.get(element.identifier) ?? new Set<number>();
    offsets.add(element.node.offset);
    offsetsByIdentifier.set(element.identifier, offsets);
  }
  const identifiersByOffset = new Map<number, readonly string[]>();
  for (const row of rowsByOffset.values()) {
    const ids =
      declared.get(row.node.offset) ??
      (row.parent && identifiersByOffset.get(row.parent.node.offset));
    if (ids?.length) identifiersByOffset.set(row.node.offset, ids);
  }
  return { model, semantic, rowsByOffset, identifiersByOffset, offsetsByIdentifier };
}

export interface CandidateTarget {
  readonly row: JsonRow;
  readonly section: string;
  readonly pointer: string;
  readonly identifiers: readonly string[];
}

export function candidatePointer(row: JsonRow): string {
  return locationSegments(row)
    .map((segment) => '/' + String(segment).replaceAll('~', '~0').replaceAll('/', '~1'))
    .join('');
}

type LocationResult = { readonly target: CandidateTarget } | { readonly error: string };

export function resolveCandidateLocation(
  candidate: CandidateInspection,
  location: string,
): LocationResult {
  let row: JsonRow | undefined;
  if (location === '' || location.startsWith('/')) {
    let node = candidate.model.root;
    for (const token of location === '' ? [] : location.slice(1).split('/')) {
      if (/~(?:[^01]|$)/.test(token)) return { error: 'JSON Pointer has an invalid escape.' };
      const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
      if (node.type === 'array' && !/^(?:0|[1-9][0-9]*)$/.test(key))
        return { error: 'JSON Pointer has an invalid array index.' };
      const expected = node.type === 'array' ? Number(key) : key;
      const child = [...entries(node)].find((entry) => entry.key === expected);
      if (!child) return { error: 'JSON Pointer does not resolve in the candidate.' };
      node = child.node;
    }
    row = candidate.rowsByOffset.get(node.offset);
  } else {
    // The response provides no category or historical/current context with a bare ID.
    // Use Studio identity occurrences and require a pointer if they span distinct objects.
    const offsets = candidate.offsetsByIdentifier.get(location);
    if (offsets && offsets.size > 1)
      return {
        error: 'Candidate identifier is ambiguous across element occurrences. Use a JSON Pointer.',
      };
    if (offsets?.size) row = candidate.rowsByOffset.get(offsets.values().next().value!);
  }
  if (!row) return { error: 'Candidate identifier does not resolve.' };
  const path = locationSegments(row);
  return {
    target: {
      row,
      section: String(path[0] ?? '(root)'),
      pointer: candidatePointer(row),
      identifiers: candidate.identifiersByOffset.get(row.node.offset) ?? [],
    },
  };
}
