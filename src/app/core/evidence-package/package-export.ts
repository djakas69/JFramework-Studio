import { evidenceText, validRange, type AnalysisDocument } from '../analysis/analysis-document';
import {
  compatibleArtifact,
  type ArtifactIdentity,
  type EvidenceSelection,
} from './evidence-selection';
import type { FeatureScope } from './feature-scope';
import { evidencePlan, rangeUnits } from './package-plan';

export const packageVersion = '0.1';
export const largePackageBytes = 5 * 1024 * 1024;
export const packageLimitations = [
  'Selection records developer intent. It does not establish semantic relevance or functional completeness.',
  'Content is copied verbatim from the selected artifact ranges. It may include extracted source or sensitive technical information.',
  'This is a technical evidence package. It does not contain a generated or validated JFramework application model.',
] as const;

export interface ValidationFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly evidenceId?: string;
}

export function validatePackage(
  scope: FeatureScope,
  selections: readonly EvidenceSelection[],
  artifact: ArtifactIdentity | null,
  document: AnalysisDocument | null,
  plan = evidencePlan(selections, artifact),
): readonly ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const required = [
    ['identifier', 'Feature identifier'],
    ['name', 'Feature name'],
    ['objective', 'Objective'],
  ] as const;
  for (const [field, label] of required) {
    if (!scope[field].trim())
      findings.push({ severity: 'error', message: label + ' is required.' });
  }
  if (!selections.length)
    findings.push({ severity: 'error', message: 'Select at least one evidence range.' });
  if (selections.length && !artifact)
    findings.push({ severity: 'error', message: 'The evidence package has no bound artifact.' });
  const compatible = artifact && compatibleArtifact(artifact, document);
  if (artifact && !compatible) {
    findings.push({
      severity: 'error',
      message: document
        ? 'The open report is incompatible with the selected artifact checksum. Reopen the original report.'
        : 'The selected evidence artifact is unavailable. Reopen the original report.',
    });
  }
  const ids = new Set<string>();
  for (const item of selections) {
    if (!item.id.trim() || ids.has(item.id))
      findings.push({
        severity: 'error',
        message: 'Evidence IDs must be unique and non-empty.',
        evidenceId: item.id,
      });
    ids.add(item.id);
    if (!item.reason.trim())
      findings.push({
        severity: 'error',
        message: 'Enter a developer selection reason.',
        evidenceId: item.id,
      });
    if (!item.label.trim())
      findings.push({
        severity: 'error',
        message: 'Enter an evidence label.',
        evidenceId: item.id,
      });
    const range = { start: item.locator.startLine, end: item.locator.endLine };
    if (
      !artifact ||
      item.locator.sha256 !== artifact.sha256 ||
      !/^[a-f0-9]{64}$/.test(item.locator.sha256) ||
      !item.locator.filename.trim() ||
      !validRange(range, artifact.lineCount)
    ) {
      findings.push({
        severity: 'error',
        message: 'The locator is invalid or identifies a different artifact.',
        evidenceId: item.id,
      });
    } else if (compatible && document && !rangeUnits(document, range)) {
      findings.push({
        severity: 'error',
        message: 'The selected range contains no original text.',
        evidenceId: item.id,
      });
    }
  }
  if (plan.identicalSelections)
    findings.push({
      severity: 'warning',
      message: 'Identical ranges are selected. Each selection is retained and content is shared.',
    });
  if (plan.overlapLines)
    findings.push({
      severity: 'warning',
      message: 'Selected ranges overlap. The exported content is deduplicated.',
    });
  return findings;
}

export function packageManifest(
  scope: FeatureScope,
  selections: readonly EvidenceSelection[],
  artifact: ArtifactIdentity,
  plan: ReturnType<typeof evidencePlan>,
  findings: readonly ValidationFinding[],
) {
  return {
    packageType: 'jframework-feature-evidence',
    formatVersion: packageVersion,
    featureScope: scope,
    baselineArtifact: artifact,
    evidenceSelections: selections,
    selectionMappings: plan.mappings,
    validationSummary: {
      errors: findings.filter((item) => item.severity === 'error').length,
      warnings: findings.filter((item) => item.severity === 'warning').length,
      findings,
    },
    limitations: packageLimitations,
  };
}

export function buildEvidencePackage(
  scope: FeatureScope,
  selections: readonly EvidenceSelection[],
  artifact: ArtifactIdentity | null,
  document: AnalysisDocument | null,
): { blob: Blob; filename: string } | null {
  const plan = evidencePlan(selections, artifact);
  const findings = validatePackage(scope, selections, artifact, document, plan);
  if (!artifact || !document || findings.some((item) => item.severity === 'error')) return null;
  const content = plan.blocks.map((block) => ({
    id: block.id,
    startLine: block.start,
    endLine: block.end,
    text: evidenceText(document, block),
  }));
  const json =
    JSON.stringify(
      { ...packageManifest(scope, selections, artifact, plan, findings), content },
      null,
      2,
    ) + '\n';
  const base = scope.identifier
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  const safe =
    !base || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(base)
      ? 'feature-' + base
      : base;
  return {
    blob: new Blob([json], { type: 'application/json' }),
    filename: `${safe}.evidence-package.v${packageVersion}.json`,
  };
}
