import type { LoadedModel } from '../../model/json-model';
import type { ModelAdoptionRecord } from '../../model/model-adoption';

export const adoptionLimitations = [
  'Adoption establishes a working revision for further development. Model approval, implementation readiness and production readiness remain unestablished.',
  'Open questions, unresolved conflicts and evidence requests remain open as recorded. Acknowledgment records developer awareness.',
  'Verification assessments are reviews of proposed scenarios. Functional verification execution is unestablished.',
  'The adopted JSON preserves the candidate declaration and may rely on the complete adoption package for envelope-specific trace links.',
] as const;

export function prepareAdoptionExport(record: ModelAdoptionRecord, model: LoadedModel) {
  const review = record.review.data;
  const manifest = {
    packageType: 'jframework-model-adoption-package',
    formatVersion: '0.1',
    adoptionId: record.id,
    adoptedAt: record.timestamp,
    feature: record.feature,
    reviewPackageIdentity: {
      packageId: record.reviewPackageId,
      filename: record.review.filename,
      originalBytesSha256: record.review.sha256,
      byteSize: record.review.byteSize,
    },
    candidateIdentity: {
      originalBytesSha256: record.resulting.originalBytesSha256,
      byteSize: record.resulting.byteSize,
      declaredModelStatus: 'candidate',
    },
    authorization: record.authorization,
    previousWorkingRevision: record.previous,
    resultingWorkingRevision: record.resulting,
    independentValidationFindings: record.validationFindings,
    outstandingIssues: review['unresolvedIssues'],
    functionalVerification: review['functionalVerification'],
    lifecycle: {
      state: 'adopted-as-working-model',
      modelApprovalEstablished: false,
      implementationReadinessEstablished: false,
      productionReadinessEstablished: false,
      functionalVerificationExecutionEstablished: false,
    },
    knownLimitations: adoptionLimitations,
  };
  const text =
    JSON.stringify(manifest, null, 2).slice(0, -2) +
    `,\n  "originalReviewPackage": ${record.review.text.trim()}\n}\n`;
  return Object.freeze({
    adoptionId: record.id,
    model: Object.freeze({
      filename: `${record.safeFeature}.adopted-working-model.json`,
      blob: new Blob([model.text], { type: 'application/json' }),
    }),
    package: Object.freeze({
      filename: `${record.safeFeature}.model-adoption.v0.1.json`,
      blob: new Blob([text], { type: 'application/json' }),
    }),
  });
}
