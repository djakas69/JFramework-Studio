import { lineIndex, validRange, type EvidenceRange } from '../../analysis/analysis-document';
import type { EvidenceSelection } from '../../evidence-package/evidence-selection';
import { checksum, nonblank } from '../artifact-json';
import type { EvidenceBlock, ImportedEvidencePackage } from '../evidence-package-input';

export interface EvidenceReference {
  readonly evidenceId: string;
  readonly baselineSha256: string;
  readonly startLine: number;
  readonly endLine: number;
}

export interface TraceEvidence {
  readonly selection: EvidenceSelection;
  readonly block: EvidenceBlock;
  readonly starts: Uint32Array;
  readonly range: EvidenceRange;
}

export function evidenceResolver(evidencePackage: ImportedEvidencePackage | null) {
  const selections = new Map(evidencePackage?.evidenceSelections.map((item) => [item.id, item]));
  const mappings = new Map(
    evidencePackage?.selectionMappings.map((item) => [item.evidenceId, item]),
  );
  const blocks = new Map(evidencePackage?.content.map((item) => [item.id, item]));
  const indexes = new Map<string, Uint32Array>();
  return (fields: Readonly<Record<keyof EvidenceReference, unknown>>) => {
    const { evidenceId, baselineSha256, startLine, endLine } = fields;
    const errors: string[] = [];
    let evidence: TraceEvidence | undefined;
    if (!nonblank(evidenceId)) errors.push('Evidence selection ID must be a non-empty string.');
    if (!checksum(baselineSha256))
      errors.push('Baseline SHA-256 must be a valid lowercase digest.');
    else if (evidencePackage && baselineSha256 !== evidencePackage.baselineArtifact.sha256)
      errors.push('Baseline SHA-256 differs from the original evidence package.');
    if (
      typeof startLine !== 'number' ||
      typeof endLine !== 'number' ||
      !validRange({ start: startLine, end: endLine })
    ) {
      errors.push('Evidence coordinates must form a valid one-based inclusive range.');
    } else if (nonblank(evidenceId) && evidencePackage) {
      const selection = selections.get(evidenceId);
      const mapping = mappings.get(evidenceId);
      const block = mapping && blocks.get(mapping.contentId);
      if (!selection) errors.push('Evidence selection ID is absent from the original request.');
      else if (startLine < selection.locator.startLine || endLine > selection.locator.endLine)
        errors.push('Evidence coordinates lie outside the selected original range.');
      else if (
        !mapping ||
        !block ||
        startLine - block.startLine + 1 < mapping.startLineInContent ||
        endLine - block.startLine + 1 > mapping.endLineInContent
      ) {
        errors.push('Evidence coordinates cannot be resolved through the selection mapping.');
      } else {
        const starts = indexes.get(block.id) ?? lineIndex(block.text);
        indexes.set(block.id, starts);
        const first = startLine - block.startLine;
        const last = endLine - block.startLine;
        if (first < 0 || last >= starts.length || endLine > block.endLine)
          errors.push('Mapped content lines are unavailable.');
        else evidence = { selection, block, starts, range: { start: startLine, end: endLine } };
      }
    }
    return { evidence, errors };
  };
}
