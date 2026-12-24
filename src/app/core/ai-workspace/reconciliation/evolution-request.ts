import {
  decisionHistoryEntry,
  type DecisionHistory,
  type IntentDecision,
} from '../../developer-intent/intent-decisions';
import type { AdoptedProjectBase } from '../../model/model-adoption';
import { entries } from '../../model/json-model';
import {
  readTargetWorkflow,
  validateTargetWorkflow,
  workflowBusinessRules,
  type TargetWorkflow,
} from '../../model/workflow-model';
import { sha256 } from '../../sha256';
import { isObject, readJsonArtifact, type JsonArtifact } from '../artifact-json';
import {
  candidatePointer,
  inspectWorkingModel,
  resolveCandidateLocation,
} from '../candidate-review/candidate-inspection';
import type { ReviewReconciliationRequest } from '../reconciliation-review/review-request';
import { decisionReference } from '../reconciliation-review/review-response';
import { sameJson, validateDecisionHistory } from './intent-decision-history';
import { reconciliationRequestId } from './reconciliation-request';

import { readPlanningOrigin, type PlanningOrigin } from '../../planning/change-plan';

export const evolutionRequestType = 'jframework-model-evolution-request';
export const deterministicProvider = 'studio-deterministic-requirement-replacement';
export const workflowProvider = 'studio-deterministic-target-workflow';
const encoder = new TextEncoder();

export interface RequirementChange {
  readonly ruleId: string;
  readonly statement: string;
  readonly rationale: string;
  readonly scope: string;
}

export interface WorkflowChange {
  readonly workflow: TargetWorkflow;
  readonly rationale: string;
}

export type EvolutionChange = RequirementChange | WorkflowChange;

export interface EvolutionContext {
  readonly planning?: PlanningOrigin;
  readonly base: {
    readonly projectId: string;
    readonly revisionId: number;
    readonly modelSha256: string;
    readonly adoptionId: string;
    readonly reviewSha256: string;
  };
  readonly change: EvolutionChange;
  readonly rulePointer?: string;
  readonly workflowPointer?: string;
  readonly workflowCollectionAddition?: '/behaviourModel' | '/behaviourModel/workflows';
  readonly decision: IntentDecision;
  readonly previousGovernor?: { readonly decisionId: string; readonly revision: number };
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

function prepareRequirement(
  candidate: ReturnType<typeof inspectWorkingModel>,
  change: RequirementChange,
  decisions: readonly IntentDecision[],
  legacyUnscopedSuccessor: boolean,
) {
  const { model } = candidate;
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
  const previous = decisions.find(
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

  return {
    provider: deterministicProvider,
    locations: [change.ruleId],
    related: [previous.id],
    title: `Revise requirement ${change.ruleId}`,
    statement: change.statement,
    scope: legacyUnscopedSuccessor ? '' : change.scope,
    pointers: {
      rulePointer: rule.pointer,
      previousGovernor: Object.freeze({
        decisionId: governor.decisionId,
        revision: governor.revision,
      }),
    },
  };
}

function prepareWorkflow(
  candidate: ReturnType<typeof inspectWorkingModel>,
  change: WorkflowChange,
  decisions: readonly IntentDecision[],
) {
  const collection = resolveCandidateLocation(candidate, '/behaviourModel/workflows');
  const decisionCollection = resolveCandidateLocation(candidate, '/developerIntent/decisions');
  if ('error' in decisionCollection || decisionCollection.target.row.node.type !== 'array')
    throw new Error(
      'Target workflow adoption requires the approved decision collection on the adopted model.',
    );
  const behaviour = [...entries(candidate.model.root)].filter(
    ({ key }) => key === 'behaviourModel',
  );
  const declarations =
    behaviour.length === 1 && behaviour[0]!.node.type === 'object'
      ? [...entries(behaviour[0]!.node)].filter(({ key }) => key === 'workflows')
      : null;
  if (
    behaviour.length &&
    (!declarations ||
      declarations.length > 1 ||
      (declarations.length === 1 &&
        ('error' in collection || collection.target.row.node.type !== 'array')))
  )
    throw new Error('The model has an invalid or ambiguous workflow collection.');
  const workflowCollectionAddition = !behaviour.length
    ? ('/behaviourModel' as const)
    : !declarations?.length
      ? ('/behaviourModel/workflows' as const)
      : undefined;

  const rules = new Map(
    workflowBusinessRules(candidate.semantic).map((rule) => [rule.identifier, rule]),
  );
  const findings = validateTargetWorkflow(
    change.workflow,
    new Set(candidate.offsetsByIdentifier.keys()),
    new Set(rules.keys()),
  );
  if (findings.length) throw new Error(findings.join(' '));
  const locations: string[] = [];
  const related = new Set<string>();
  for (const id of change.workflow.businessRuleIds) {
    const element = rules.get(id)!;
    const row = candidate.rowsByOffset.get(element.node.offset);
    if (!row) throw new Error('Workflow rules must be current business rule declarations.');
    locations.push(candidatePointer(row));
    for (const reference of candidate.semantic
      .outgoing(element)
      .filter(({ property }) => property === 'decisionId')) {
      const governor = reference.target;
      if (
        !governor ||
        !decisions.some(
          ({ id, revision, status }) =>
            id === governor.identifier && revision === governor.revision && status === 'Approved',
        )
      )
        throw new Error('Unresolved approved governing decision for ' + id + '.');
      related.add(governor.identifier);
    }
  }
  return {
    provider: workflowProvider,
    locations,
    related: [...related],
    title: 'Add target workflow ' + change.workflow.name,
    statement:
      change.workflow.description.trim() ||
      'Add the explicitly designed target workflow ' + change.workflow.name + '.',
    scope: '',
    pointers: {
      workflowPointer:
        '/behaviourModel/workflows/' +
        ('target' in collection ? (collection.target.row.node.children?.length ?? 0) : 0),
      ...(workflowCollectionAddition ? { workflowCollectionAddition } : {}),
    },
  };
}

function readWorkflowChange(raw: unknown): WorkflowChange {
  if (!isObject(raw) || typeof raw['rationale'] !== 'string' || !raw['rationale'].trim())
    throw new Error('Enter a rationale for the target workflow.');
  return { workflow: readTargetWorkflow(raw['workflow']), rationale: raw['rationale'] };
}

async function prepare(
  base: AdoptedProjectBase,
  change: EvolutionChange,
  legacyUnscopedSuccessor = false,
  planning?: PlanningOrigin,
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
  const operation =
    'workflow' in change
      ? prepareWorkflow(candidate, change, original.intent.decisions)
      : prepareRequirement(candidate, change, original.intent.decisions, legacyUnscopedSuccessor);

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
    featureId: original.intent.context.request.evidence.featureScope.identifier,
    type: 'workflow' in change ? 'Add' : 'Change',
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
    title: operation.title,
    statement: operation.statement,
    rationale: change.rationale,
    scopeTarget: operation.scope,
    modelLocations: Object.freeze(operation.locations),
    relatedDecisionIds: Object.freeze(operation.related),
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
  const manifest = {
    requestType: evolutionRequestType,
    formatVersion: '0.1',
    provider: operation.provider,
    base: binding,
    ...(planning ? { planning } : {}),
    change,
    ...operation.pointers,
    approvalHistory,
    operativeDecision: { decisionId: approved.id, revision: approved.revision },
  };
  const requestId = await reconciliationRequestId(
    await sha256(encoder.encode(JSON.stringify(manifest))),
    {
      additionalInstructions: operation.provider,
    },
  );
  const evolution: EvolutionContext = Object.freeze({
    base: binding,
    ...(planning ? { planning } : {}),
    change,
    ...operation.pointers,
    decision: approved,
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
  change: EvolutionChange,
  origin?: PlanningOrigin,
): Promise<ReviewReconciliationRequest> {
  const normalized = 'workflow' in change ? readWorkflowChange(change) : readChange(change);
  const { data, ...context } = await prepare(base, normalized, false, readPlanningOrigin(origin));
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
  const provider = artifact.data['provider'];
  if (
    artifact.data['formatVersion'] !== '0.1' ||
    (provider !== deterministicProvider && provider !== workflowProvider)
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
    provider === workflowProvider
      ? readWorkflowChange(artifact.data['change'])
      : readChange(artifact.data['change']),
    legacyUnscopedSuccessor,
    readPlanningOrigin(artifact.data['planning']),
  );
  if (!sameJson(data, artifact.data))
    throw new Error(
      'Evolution request does not match the exact adopted base, approved intent or history.',
    );
  return Object.freeze({ ...context, artifact });
}
