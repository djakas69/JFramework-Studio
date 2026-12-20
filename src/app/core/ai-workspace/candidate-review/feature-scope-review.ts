import { scopeFields, scopeLists } from '../../evidence-package/feature-scope';
import { isObject } from '../artifact-json';
import type { ReviewRequest } from './review-request';
import type { ReviewFinding, ReviewResponse } from './review-response';

export function compareFeatureScope(
  request: ReviewRequest,
  response: ReviewResponse,
): ReviewFinding[] {
  const model = response.artifact.data['candidateModel'];
  if (!isObject(model)) return [];
  const scope = model['featureScope'];
  if (!isObject(scope)) return [];
  const expected = request.evidence.featureScope;
  const differences: ReviewFinding[] = [];
  for (const [key, label] of [...scopeFields, ...scopeLists]) {
    const declared = expected[key];
    const actual = scope[key];
    const match = Array.isArray(declared)
      ? Array.isArray(actual) &&
        declared.length === actual.length &&
        declared.every((item, index) => item === actual[index])
      : declared === actual;
    if (!match)
      differences.push({
        severity: 'error',
        message: `Developer scope · ${Object.hasOwn(scope, key) ? 'Changed' : 'Missing'} ${label} in the candidate.`,
      });
  }
  const metadata = model['metadata'];
  if (isObject(metadata)) {
    const aliases = [
      ['featureIdentifier', expected.identifier],
      ['feature', expected.name],
      ['sourceTechnology', expected.sourceTechnology],
      ['targetTechnology', expected.targetTechnology],
    ] as const;
    for (const [key, value] of aliases) {
      if (Object.hasOwn(metadata, key) && metadata[key] !== value)
        differences.push({
          severity: 'error',
          message: `Candidate metadata.${key} contradicts the developer scope.`,
        });
    }
    const baseline = metadata['baseline'];
    if (
      isObject(baseline) &&
      (baseline['sha256'] !== request.evidence.baselineArtifact.sha256 ||
        baseline['filename'] !== request.evidence.baselineArtifact.filename)
    ) {
      differences.push({
        severity: 'error',
        message: 'Candidate metadata.baseline contradicts the request baseline.',
      });
    }
  }

  const extensions = Object.keys(scope).filter((key) => !Object.hasOwn(expected, key));
  if (extensions.length)
    differences.push({
      severity: 'manual',
      message: `Review extra candidate scope fields separately from developer declarations: ${extensions.join(', ')}.`,
    });
  return differences;
}
