export interface AnalysisFile {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number;
}
export interface AnalysisSection {
  readonly kind: string;
  readonly heading: string;
  readonly start: number;
  readonly end: number;
  readonly parent: number | null;
  readonly depth: number;
}
export interface AnalysisDocument {
  readonly file: AnalysisFile;
  readonly text: string;
  readonly sha256: string;
  readonly lineStarts: Uint32Array;
  readonly sections: readonly AnalysisSection[];
  readonly format: 'roslyn-text' | 'unclassified';
  readonly diagnostics: readonly string[];
}
export interface EvidenceRange {
  readonly start: number;
  readonly end: number;
}

export function lineIndex(text: string): Uint32Array {
  const starts = [0];
  const newline = /\r\n|[\r\n]/g;
  while (newline.exec(text)) starts.push(newline.lastIndex);
  return Uint32Array.from(starts);
}

export function lineText(text: string, starts: Uint32Array, line: number): string {
  const start = starts[line - 1]!;
  let end = starts[line] ?? text.length;
  if (end > start && text.charCodeAt(end - 1) === 10) end--;
  if (end > start && text.charCodeAt(end - 1) === 13) end--;
  return text.slice(start, end);
}

export function validRange(range: EvidenceRange, count = Number.MAX_SAFE_INTEGER): boolean {
  return (
    Number.isSafeInteger(range.start) &&
    Number.isSafeInteger(range.end) &&
    range.start >= 1 &&
    range.end >= range.start &&
    range.end <= count
  );
}

export function evidenceText(document: AnalysisDocument, range: EvidenceRange): string | null {
  return validRange(range, document.lineStarts.length)
    ? document.text.slice(
        document.lineStarts[range.start - 1],
        document.lineStarts[range.end] ?? document.text.length,
      )
    : null;
}

export function evidenceLocator(document: AnalysisDocument, range: EvidenceRange) {
  return validRange(range, document.lineStarts.length)
    ? {
        filename: document.file.name,
        sha256: document.sha256,
        startLine: range.start,
        endLine: range.end,
      }
    : null;
}
