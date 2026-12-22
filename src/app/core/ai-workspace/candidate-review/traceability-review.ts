import { isObject, nonblank } from '../artifact-json';
import type { ImportedEvidencePackage } from '../evidence-package-input';
import { evidenceResolver, type TraceEvidence } from './embedded-evidence';
import { resolveCandidateLocation, type CandidateTarget } from './candidate-inspection';
import type { ReviewFinding, ReviewResponse } from './review-response';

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
  const resolveEvidence = evidenceResolver(evidencePackage);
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

      const resolved = resolveEvidence({
        evidenceId: record['evidenceId'],
        baselineSha256: record['baselineSha256'],
        startLine: record['startLine'],
        endLine: record['endLine'],
      });
      errors.push(...resolved.errors);
      evidence = resolved.evidence;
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
