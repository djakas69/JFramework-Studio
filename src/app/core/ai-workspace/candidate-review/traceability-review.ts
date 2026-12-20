import { lineIndex, validRange, type EvidenceRange } from '../../analysis/analysis-document';
import type { EvidenceSelection } from '../../evidence-package/evidence-selection';
import { isObject, nonblank } from '../artifact-json';
import type { EvidenceBlock, ImportedEvidencePackage } from '../evidence-package-input';
import { resolveCandidateLocation, type CandidateTarget } from './candidate-inspection';
import type { ReviewFinding, ReviewResponse } from './review-response';

export interface TraceEvidence {
  readonly selection: EvidenceSelection;
  readonly block: EvidenceBlock;
  readonly starts: Uint32Array;
  readonly range: EvidenceRange;
}

export interface ReviewedTrace {
  readonly index: number;
  readonly modelLocation: string | null;
  readonly evidenceId: string | null;
  readonly target?: CandidateTarget;
  readonly evidence?: TraceEvidence;
  readonly status: 'valid' | 'invalid' | 'awaiting-request';
  readonly errors: readonly string[];
}

export function reviewTraceability(
  response: ReviewResponse,
  evidencePackage: ImportedEvidencePackage | null,
) {
  const selections = new Map(evidencePackage?.evidenceSelections.map((item) => [item.id, item]));
  const mappings = new Map(
    evidencePackage?.selectionMappings.map((item) => [item.evidenceId, item]),
  );
  const blocks = new Map(evidencePackage?.content.map((item) => [item.id, item]));
  const blockIndexes = new Map<string, Uint32Array>();
  const candidate = response.candidate;
  const traces: ReviewedTrace[] = response.traceRecords.map((record, index) => {
    const errors: string[] = [];
    let modelLocation: string | null = null;
    let evidenceId: string | null = null;
    let target: CandidateTarget | undefined;
    let evidence: TraceEvidence | undefined;
    if (isObject(record)) {
      if (typeof record['modelLocation'] === 'string') modelLocation = record['modelLocation'];
      if (nonblank(record['evidenceId'])) evidenceId = record['evidenceId'];
      if (modelLocation === null) {
        errors.push('Model location must be a JSON Pointer or element identifier.');
      } else if (candidate) {
        const resolved = resolveCandidateLocation(candidate, modelLocation);
        if ('error' in resolved) errors.push(resolved.error);
        else target = resolved.target;
      } else {
        errors.push('The candidate model is unavailable for location resolution.');
      }

      if (!evidenceId) errors.push('Evidence selection ID must be a non-empty string.');
      const { baselineSha256, startLine, endLine } = record;
      if (typeof baselineSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(baselineSha256)) {
        errors.push('Baseline SHA-256 must be a valid lowercase digest.');
      } else if (evidencePackage && baselineSha256 !== evidencePackage.baselineArtifact.sha256) {
        errors.push('Baseline SHA-256 differs from the original evidence package.');
      }

      if (
        typeof startLine !== 'number' ||
        typeof endLine !== 'number' ||
        !validRange({ start: startLine, end: endLine })
      ) {
        errors.push('Evidence coordinates must form a valid one-based inclusive range.');
      } else if (evidenceId && evidencePackage) {
        const selection = selections.get(evidenceId);
        if (!selection) {
          errors.push('Evidence selection ID is absent from the original request.');
        } else if (startLine < selection.locator.startLine || endLine > selection.locator.endLine) {
          errors.push('Evidence coordinates lie outside the selected original range.');
        } else {
          const mapping = mappings.get(evidenceId);
          const block = mapping && blocks.get(mapping.contentId);
          if (
            !mapping ||
            !block ||
            startLine - block.startLine + 1 < mapping.startLineInContent ||
            endLine - block.startLine + 1 > mapping.endLineInContent
          ) {
            errors.push('Evidence coordinates cannot be resolved through the selection mapping.');
          } else {
            const starts = blockIndexes.get(block.id) ?? lineIndex(block.text);
            blockIndexes.set(block.id, starts);
            const first = startLine - block.startLine;
            const last = endLine - block.startLine;
            if (first < 0 || last >= starts.length || endLine > block.endLine)
              errors.push('Mapped content lines are unavailable.');
            else evidence = { selection, block, starts, range: { start: startLine, end: endLine } };
          }
        }
      }
    } else {
      errors.push('Evidence traceability record must be a JSON object.');
    }
    return {
      index,
      modelLocation,
      evidenceId,
      target,
      evidence,
      errors,
      status: errors.length ? 'invalid' : evidence ? 'valid' : 'awaiting-request',
    };
  });

  const findings: ReviewFinding[] = [];
  const invalid = traces.filter((trace) => trace.status === 'invalid').length;
  if (invalid)
    findings.push({
      severity: 'error',
      message: `${invalid} evidence trace record(s) have integrity errors. Inspect the records in Evidence Traceability.`,
    });

  const model = response.artifact.data['candidateModel'];
  const traceability = isObject(model) ? model['traceability'] : undefined;
  if (!candidate || !isObject(traceability) || !Object.hasOwn(traceability, 'claimLinks'))
    return { traces, findings };
  const links = traceability['claimLinks'];
  if (!Array.isArray(links)) {
    findings.push({
      severity: 'error',
      message: 'Candidate traceability.claimLinks must be an array when supplied.',
    });
    return { traces, findings };
  }
  for (const [index, link] of links.entries()) {
    const position = isObject(link) ? link['evidenceTraceabilityIndex'] : undefined;
    if (
      typeof position !== 'number' ||
      !Number.isSafeInteger(position) ||
      position < 0 ||
      position >= traces.length
    ) {
      findings.push({
        severity: 'error',
        message: `Claim link ${index + 1} has an invalid zero-based evidenceTraceabilityIndex.`,
      });
      continue;
    }
    const modelLocation = isObject(link) ? link['modelLocation'] : undefined;
    const linked =
      typeof modelLocation === 'string' ? resolveCandidateLocation(candidate, modelLocation) : null;
    if (
      !linked ||
      'error' in linked ||
      linked.target.row.node.offset !== traces[position]?.target?.row.node.offset
    ) {
      findings.push({
        severity: 'error',
        message: `Claim link ${index + 1} has an unresolved or inconsistent model location.`,
      });
    }
  }
  return { traces, findings };
}
