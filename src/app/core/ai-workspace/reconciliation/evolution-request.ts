import {
  decisionHistoryEntry,
  type DecisionHistory,
  type IntentDecision,
} from '../../developer-intent/intent-decisions';
import type { AdoptedProjectBase } from '../../model/model-adoption';
import { sha256 } from '../../sha256';
import { isObject, readJsonArtifact, type JsonArtifact } from '../artifact-json';
import {
  inspectWorkingModel,
  resolveCandidateLocation,
} from '../candidate-review/candidate-inspection';
import type { ReviewReconciliationRequest } from '../reconciliation-review/review-request';
import { decisionReference } from '../reconciliation-review/review-response';
import { sameJson, validateDecisionHistory } from './intent-decision-history';
import { reconciliationRequestId } from './reconciliation-request';

export const evolutionRequestType = 'jframework-model-evolution-request';
export const deterministicProvider = 'studio-deterministic-requirement-replacement';
const encoder = new TextEncoder();

export interface RequirementChange {
  readonly ruleId: string;
  readonly statement: string;
  readonly rationale: string;
  readonly scope: string;
}

export interface EvolutionContext {
  readonly base: {
    readonly projectId: string;
    readonly revisionId: number;
    readonly modelSha256: string;
    readonly adoptionId: string;
    readonly reviewSha256: string;
  };
  readonly change: RequirementChange;
  readonly rulePointer: string;
  readonly decision: IntentDecision;
  readonly previousGovernor: { readonly decisionId: string; readonly revision: number };
  readonly history: readonly DecisionHistory[];
  readonly parentResponse: JsonArtifact;
  readonly reviewNotes: Readonly<Record<string, string>>;
}

function readChange(raw: unknown): RequirementChange {
  if (
    !isObject(raw) ||
    typeof raw['ruleId'] !== 'string' ||
    !raw['ruleId'] ||
    typeof raw['statement'] !== 'string' ||
    !raw['statement'].trim() ||
    typeof raw['rationale'] !== 'string' ||
    !raw['rationale'].trim() ||
    typeof raw['scope'] !== 'string' ||
    !raw['scope'].trim()
  )
    throw new Error('Enter a complete requirement statement, rationale and existing rule scope.');
  return Object.freeze({
    ruleId: raw['ruleId'],
    statement: raw['statement'],
    rationale: raw['rationale'],
    scope: raw['scope'],
  });
}

async function prepare(
  base: AdoptedProjectBase,
  change: RequirementChange,
  legacyUnscopedSuccessor = false,
) {
  const { model, adoption, projectId, revisionId } = base;
  const modelSha256 = await sha256(encoder.encode(model.text));
  if (
    adoption.resulting.originalBytesSha256 !== modelSha256 ||
    adoption.resulting.revisionId !== revisionId
  )
    throw new Error('Evolution requires the exact model bytes of an adopted revision.');
  const original = adoption.reconciliation;
  const parentResponse = adoption.originalResponse;
  const issues = adoption.review.data['unresolvedIssues'];
  const notes = isObject(issues) ? issues['reviewNotes'] : undefined;
  if (!isObject(notes) || !Object.values(notes).every((item) => typeof item === 'string'))
    throw new Error('The previous review does not provide valid unresolved issue notes.');
  const conflicts = parentResponse.data['unresolvedConflicts'];
  if (!Array.isArray(conflicts) || conflicts.length)
    throw new Error(
      'Resolve blocking conflicts through developer review before evolving this model.',
    );
  const candidate = inspectWorkingModel(model);
  const target = resolveCandidateLocation(candidate, change.ruleId);
  if ('error' in target || !/^\/businessRules\/\d+$/.test(target.target.pointer))
    throw new Error('Only unique business rules can use deterministic requirement replacement.');
  const rule = target.target;
  const json = JSON.parse(model.text.trim()) as Record<string, unknown>;
  const rules = json['businessRules'] as unknown[];
  const ruleData = rules[Number(rule.pointer.split('/').at(-1))];
  if (
    !isObject(ruleData) ||
    ruleData['id'] !== change.ruleId ||
    ruleData['classification'] !== 'developerIntent' ||
    typeof ruleData['statement'] !== 'string' ||
    !ruleData['statement'].trim()
  )
    throw new Error(
      'The provider can replace a developer-intent rule statement only. Source facts are protected.',
    );
  if (ruleData['scopeTarget'] !== change.scope)
    throw new Error('Deterministic reconciliation can only use the exact existing rule scope.');
  if (ruleData['statement'].trim() === change.statement.trim())
    throw new Error('Enter a statement that changes the existing requirement.');
  const governor = ruleData['governingDecision'];
  if (!isObject(governor) || !decisionReference(governor) || Object.keys(governor).length !== 2)
    throw new Error('The business rule needs an unambiguous governing decision and revision.');
  const previous = original.intent.decisions.find(
    (item) =>
      item.id === governor.decisionId &&
      item.revision === governor.revision &&
      item.status === 'Approved' &&
      item.type === 'Change',
  );
  const intentModel = json['developerIntent'];
  const declarations = isObject(intentModel) ? intentModel['decisions'] : undefined;
  if (
    !previous ||
    !Array.isArray(declarations) ||
    !declarations.some(
      (item) =>
        isObject(item) &&
        item['id'] === previous.id &&
        item['revision'] === previous.revision &&
        item['status'] === 'Approved' &&
        item['statement'] === ruleData['statement'],
    )
  )
    throw new Error('The current rule statement must match its recorded approved Change decision.');

  const context = {
    ...original.intent.context,
    candidate,
    traces: original.intent.context.traces.map((trace) => {
      if (trace.modelLocation === null || !trace.target) return trace;
      const current = resolveCandidateLocation(candidate, trace.modelLocation);
      if ('error' in current)
        throw new Error('An original source trace no longer resolves on the base revision.');
      return Object.freeze({ ...trace, target: current.target });
    }),
  };
  const previousHistory =
    original.evolution?.history ?? original.intent.artifact.data['decisionHistory'];
  validateDecisionHistory(previousHistory, context, original.intent.decisions);
  const history = previousHistory as readonly DecisionHistory[];
  const nextId =
    'DI-' + String(history.filter((item) => item.event === 'Created').length + 1).padStart(3, '0');
  if (candidate.offsetsByIdentifier.has(nextId))
    throw new Error('The next intent ID conflicts with an existing model identifier.');
  const draft: IntentDecision = Object.freeze({
    id: nextId,
    revision: 1,
    featureId: previous.featureId,
    type: 'Change',
    status: 'Draft',
    title: '',
    statement: '',
    rationale: '',
    questionIds: Object.freeze([]),
    modelLocations: Object.freeze([]),
    relatedDecisionIds: Object.freeze([]),
    evidenceReferences: Object.freeze([]),
    scopeTarget: '',
    constraintCategory: null,
    constraintScope: '',
  });
  const revised: IntentDecision = Object.freeze({
    ...draft,
    revision: 2,
    title: `Revise requirement ${change.ruleId}`,
    statement: change.statement,
    rationale: change.rationale,
    scopeTarget: legacyUnscopedSuccessor ? '' : change.scope,
    modelLocations: Object.freeze([change.ruleId]),
    relatedDecisionIds: Object.freeze([previous.id]),
  });
  const approved: IntentDecision = Object.freeze({ ...revised, revision: 3, status: 'Approved' });
  const approvalHistory = [
    decisionHistoryEntry(history.length + 1, draft, 'Created', null),
    decisionHistoryEntry(history.length + 2, revised, 'Edited', draft),
    decisionHistoryEntry(history.length + 3, approved, 'Approved', revised),
  ];
  const decisions = Object.freeze([...original.intent.decisions, approved]);
  const completeHistory = Object.freeze([...history, ...approvalHistory]);
  validateDecisionHistory(completeHistory, context, decisions);
  const binding = Object.freeze({
    projectId,
    revisionId,
    modelSha256,
    adoptionId: adoption.id,
    reviewSha256: adoption.review.sha256,
  });
  const previousGovernor = Object.freeze({
    decisionId: governor.decisionId,
    revision: governor.revision,
  });
  const manifest = {
    requestType: evolutionRequestType,
    formatVersion: '0.1',
    provider: deterministicProvider,
    base: binding,
    change,
    rulePointer: rule.pointer,
    previousGovernor,
    approvalHistory,
    operativeDecision: { decisionId: approved.id, revision: approved.revision },
  };
  const requestId = await reconciliationRequestId(
    await sha256(encoder.encode(JSON.stringify(manifest))),
    {
      additionalInstructions: deterministicProvider,
    },
  );
  const evolution: EvolutionContext = Object.freeze({
    base: binding,
    change,
    rulePointer: rule.pointer,
    decision: approved,
    previousGovernor,
    history: completeHistory,
    parentResponse,
    reviewNotes: notes as Readonly<Record<string, string>>,
  });
  return {
    data: { ...manifest, requestId },
    requestId,
    evolution,
    intent: { ...original.intent, context, decisions, historyCount: completeHistory.length },
    declaredIntentSha256: original.declaredIntentSha256,
  };
}

export async function buildEvolutionRequest(
  base: AdoptedProjectBase,
  change: RequirementChange,
): Promise<ReviewReconciliationRequest> {
  const { data, ...context } = await prepare(base, readChange(change));
  const artifact = await readJsonArtifact(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
    base.adoption.safeFeature + '.model-evolution-request.v0.1.json',
    'Model Evolution Request',
  );
  return Object.freeze({ ...context, artifact });
}

export async function importEvolutionRequest(
  artifact: JsonArtifact,
  base?: AdoptedProjectBase,
): Promise<ReviewReconciliationRequest> {
  if (!base)
    throw new Error(
      'Open the associated project and review this evolution against its adopted base revision.',
    );
  if (
    artifact.data['formatVersion'] !== '0.1' ||
    artifact.data['provider'] !== deterministicProvider
  )
    throw new Error('Unsupported deterministic evolution request format or provider.');
  const approvalHistory = artifact.data['approvalHistory'];
  const finalEvent: unknown = Array.isArray(approvalHistory) ? approvalHistory.at(-1) : undefined;
  const snapshot = isObject(finalEvent) ? finalEvent['snapshot'] : undefined;
  // Earlier 0.1 requests recorded the exact scope in change.scope alone.
  // Rebuild their original form only on import, including all identity checks.
  const legacyUnscopedSuccessor = isObject(snapshot) && snapshot['scopeTarget'] === '';
  const { data, ...context } = await prepare(
    base,
    readChange(artifact.data['change']),
    legacyUnscopedSuccessor,
  );
  if (!sameJson(data, artifact.data))
    throw new Error(
      'Evolution request does not match the exact adopted base, approved intent or history.',
    );
  return Object.freeze({ ...context, artifact });
}
