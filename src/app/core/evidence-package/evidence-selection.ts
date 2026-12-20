import {
  lineText,
  type AnalysisDocument,
  type EvidenceRange,
  type evidenceLocator,
} from '../analysis/analysis-document';

export type EvidenceLocator = NonNullable<ReturnType<typeof evidenceLocator>>;
export interface EvidenceSelection {
  readonly id: string;
  readonly label: string;
  readonly locator: EvidenceLocator;
  readonly category?: string;
  readonly symbolId?: string;
  readonly reason: string;
}
export interface ArtifactIdentity {
  readonly filename: string;
  readonly sha256: string;
  readonly byteSize: number;
  readonly lineCount: number;
}

export function artifactIdentity(document: AnalysisDocument): ArtifactIdentity {
  return {
    filename: document.file.name,
    sha256: document.sha256,
    byteSize: document.file.size,
    lineCount: document.lineStarts.length,
  };
}

export function compatibleArtifact(
  identity: ArtifactIdentity,
  document: AnalysisDocument | null,
): boolean {
  return (
    !!document &&
    identity.sha256 === document.sha256 &&
    identity.byteSize === document.file.size &&
    identity.lineCount === document.lineStarts.length
  );
}

export function describeRange(document: AnalysisDocument, range: EvidenceRange) {
  const sections = document.sections;
  let lower = 0;
  let upper = sections.length;
  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2);
    if (sections[middle]!.start <= range.start) lower = middle + 1;
    else upper = middle;
  }
  let index: number | null = lower ? lower - 1 : null;
  while (index !== null && sections[index]!.end < range.end) index = sections[index]!.parent;
  const section = index === null ? undefined : sections[index]!;
  let symbolId: string | undefined;
  if (
    section &&
    ['Type', 'Method', 'Constructor', 'Field', 'Property', 'Event'].includes(section.kind)
  ) {
    const indent = section.heading.match(/^ */)?.[0].length ?? 0;
    const values: string[] = [];
    for (let line = section.start + 1; line <= Math.min(section.end, section.start + 32); line++) {
      const text = lineText(document.text, document.lineStarts, line);
      if (!text.trim()) continue;
      const column = text.match(/^ */)?.[0].length ?? 0;
      if (column <= indent) break;
      if (column !== indent + 2) continue;
      if (
        /^(?:Method|Constructor|Field|Property|Event|Calls method|Control Flow Graph|Data Flow Analysis|Parameter declaration):/.test(
          text.trimStart(),
        )
      )
        break;
      const match = /^Symbol ID:\s*(\S.*)$/.exec(text.trimStart());
      if (match && line >= range.start && line <= range.end) values.push(match[1]!);
    }
    if (values.length === 1) symbolId = values[0];
  }
  return {
    label:
      section?.start === range.start && section?.end === range.end
        ? section.heading.trimStart()
        : range.start === range.end
          ? `Line ${range.start}`
          : `Lines ${range.start}–${range.end}`,
    category: section?.kind,
    symbolId,
  };
}
