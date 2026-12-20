import type { AnalysisDocument, EvidenceRange } from '../analysis/analysis-document';
import { validRange } from '../analysis/analysis-document';
import type { ArtifactIdentity, EvidenceSelection } from './evidence-selection';

export interface MergedRange extends EvidenceRange {
  readonly id: string;
}
export interface SelectionMapping {
  readonly evidenceId: string;
  readonly contentId: string;
  readonly startLineInContent: number;
  readonly endLineInContent: number;
}
export interface Overlap {
  readonly left: string;
  readonly right: string;
  readonly kind: 'identical' | 'contained' | 'partial';
}

export function evidencePlan(
  selections: readonly EvidenceSelection[],
  identity: ArtifactIdentity | null,
) {
  const ranges = selections
    .map((selection) => ({
      id: selection.id,
      start: selection.locator.startLine,
      end: selection.locator.endLine,
    }))
    .filter((range) => identity && validRange(range, identity.lineCount))
    .sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));

  const blocks: { id: string; start: number; end: number }[] = [];
  const mappings: SelectionMapping[] = [];
  const events = new Map<number, number>();
  let totalLineOccurrences = 0;
  let previous: (typeof blocks)[number] | undefined;
  for (const range of ranges) {
    totalLineOccurrences += range.end - range.start + 1;
    events.set(range.start, (events.get(range.start) ?? 0) + 1);
    events.set(range.end + 1, (events.get(range.end + 1) ?? 0) - 1);
    if (!previous || range.start > previous.end + 1) {
      previous = { id: 'C-' + (blocks.length + 1), start: range.start, end: range.end };
      blocks.push(previous);
    } else {
      previous.end = Math.max(previous.end, range.end);
    }
    mappings.push({
      evidenceId: range.id,
      contentId: previous.id,
      startLineInContent: range.start - previous.start + 1,
      endLineInContent: range.end - previous.start + 1,
    });
  }

  let overlapLines = 0;
  let depth = 0;
  let last = 0;
  for (const [line, delta] of [...events].sort((a, b) => a[0] - b[0])) {
    if (depth > 1) overlapLines += line - last;
    depth += delta;
    last = line;
  }
  const uniqueLines = blocks.reduce((sum, block) => sum + block.end - block.start + 1, 0);
  const overlaps: Overlap[] = [];
  const identicalSelections = ranges.filter(
    (range, index) =>
      index > 0 && ranges[index - 1]!.start === range.start && ranges[index - 1]!.end === range.end,
  ).length;
  let moreOverlaps = false;
  pairs: for (const [index, left] of ranges.entries()) {
    for (let cursor = index + 1; cursor < ranges.length; cursor++) {
      const right = ranges[cursor]!;
      if (right.start > left.end) break;
      if (overlaps.length === 200) {
        moreOverlaps = true;
        break pairs;
      }
      overlaps.push({
        left: left.id,
        right: right.id,
        kind:
          left.start === right.start && left.end === right.end
            ? 'identical'
            : right.end <= left.end
              ? 'contained'
              : 'partial',
      });
    }
  }
  return {
    blocks: blocks as readonly MergedRange[],
    mappings,
    overlaps,
    moreOverlaps,
    identicalSelections,
    totalLineOccurrences,
    uniqueLines,
    overlapLines,
    duplicateOccurrences: totalLineOccurrences - uniqueLines,
  };
}

export function rangeUnits(document: AnalysisDocument, range: EvidenceRange): number {
  return (
    (document.lineStarts[range.end] ?? document.text.length) - document.lineStarts[range.start - 1]!
  );
}
