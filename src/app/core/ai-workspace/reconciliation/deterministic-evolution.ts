import { resolveCandidateLocation } from '../candidate-review/candidate-inspection';
import type { ReviewReconciliationRequest } from '../reconciliation-review/review-request';
import { reconciliationResponseContract } from './reconciliation-request';
import { deterministicProvider, workflowProvider } from './evolution-request';

export function deterministicEvolutionText(request: ReviewReconciliationRequest): string {
  const context = request.evolution;
  if (!context)
    throw new Error('The deterministic provider requires a validated evolution request.');
  const { candidate } = request.intent.context;
  const { model } = candidate;
  const { rulePointer, workflowPointer, workflowCollectionAddition, decision, change } = context;
  const governor = { decisionId: decision.id, revision: decision.revision };
  const nodeAt = (pointer: string) => {
    const target = resolveCandidateLocation(candidate, pointer);
    if ('error' in target)
      throw new Error('An authorized change no longer matches the original JSON.');
    return target.target.row.node;
  };
  const replace = (pointer: string, value: unknown) => {
    const { offset, length } = nodeAt(pointer);
    return {
      start: model.offset + offset,
      end: model.offset + offset + length,
      text: JSON.stringify(value),
    };
  };
  const append = (pointer: string, value: unknown, key?: string) => {
    const node = nodeAt(pointer);
    if (node.type !== (key ? 'object' : 'array'))
      throw new Error('Cannot append to the existing model collection at ' + pointer + '.');
    const last = node.children?.at(-1);
    const start = model.offset + (last ? last.offset + last.length : node.offset + 1);
    const property = key ? JSON.stringify(key) + ': ' : '';
    return {
      start,
      end: start,
      text: (last ? ',\n      ' : '\n      ') + property + JSON.stringify(value),
    };
  };
  const isWorkflow = 'workflow' in change;
  const decisionsPointer = '/developerIntent/decisions';
  const decisionPointer = decisionsPointer + '/' + (nodeAt(decisionsPointer).children?.length ?? 0);
  const originalLocations: string[] = [];
  const affected = [decisionPointer];
  const edits = [
    append(decisionsPointer, {
      ...decision,
      classification: 'developerIntent',
      targetRuleIds: isWorkflow ? change.workflow.businessRuleIds : [change.ruleId],
    }),
  ];
  if (isWorkflow && workflowPointer) {
    affected.unshift(workflowCollectionAddition ?? workflowPointer);
    const workflow = {
      ...change.workflow,
      classification: 'developerIntent',
      governingDecision: governor,
    };
    edits.push(
      workflowCollectionAddition === '/behaviourModel'
        ? append('', { workflows: [workflow] }, 'behaviourModel')
        : workflowCollectionAddition === '/behaviourModel/workflows'
          ? append('/behaviourModel', [workflow], 'workflows')
          : append('/behaviourModel/workflows', workflow),
    );
  } else if (!isWorkflow && rulePointer) {
    const statement = rulePointer + '/statement';
    const id = rulePointer + '/governingDecision/decisionId';
    const revision = rulePointer + '/governingDecision/revision';
    originalLocations.push(statement, id, revision);
    affected.unshift(statement, id, revision);
    edits.push(
      replace(statement, change.statement),
      replace(id, decision.id),
      replace(revision, decision.revision),
    );
  } else {
    throw new Error('The approved change has no supported model location.');
  }
  edits.sort((a, b) => b.start - a.start);
  const candidateText = edits.reduce(
    (text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end),
    model.text,
  );
  const original = context.parentResponse.data;
  const response = {
    responseType: reconciliationResponseContract.responseType,
    formatVersion: reconciliationResponseContract.formatVersion,
    requestId: request.requestId,
    provider: isWorkflow ? workflowProvider : deterministicProvider,
    decisionReconciliationResults: [
      {
        ...governor,
        outcome: 'applied',
        affectedModelLocations: affected,
        reason: isWorkflow
          ? 'Appended the explicitly approved target workflow and linked its governing decision.'
          : 'Applied the explicitly approved replacement statement and linked its successor decision.',
      },
    ],
    modelChangeTraceability: [
      {
        changeSummary: isWorkflow
          ? 'Add the authored target workflow and its approved governing decision.'
          : 'Replace the requirement statement, update its governing decision and append the approved successor.',
        originalModelLocations: originalLocations,
        affectedModelLocations: affected,
        governingDecisions: [governor],
        evidenceReferences: [],
        idChanges: [],
      },
    ],
    unresolvedQuestions: original['unresolvedQuestions'],
    unresolvedConflicts: original['unresolvedConflicts'],
    additionalEvidenceRequests: original['additionalEvidenceRequests'],
    knownLimitations: original['knownLimitations'],
  };
  return (
    JSON.stringify(response, null, 2).slice(0, -2) +
    `,\n  "reconciledCandidateModel": ${candidateText}\n}\n`
  );
}
