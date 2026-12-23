import { resolveCandidateLocation } from '../candidate-review/candidate-inspection';
import type { ReviewReconciliationRequest } from '../reconciliation-review/review-request';
import { reconciliationResponseContract } from './reconciliation-request';
import { deterministicProvider } from './evolution-request';

export function deterministicEvolutionText(request: ReviewReconciliationRequest): string {
  const context = request.evolution;
  if (!context)
    throw new Error('The deterministic provider requires a validated evolution request.');
  const { candidate } = request.intent.context;
  const { model } = candidate;
  const { rulePointer, decision, change } = context;
  const governor = { decisionId: decision.id, revision: decision.revision };
  const nodeAt = (pointer: string) => {
    const target = resolveCandidateLocation(candidate, pointer);
    if ('error' in target)
      throw new Error('An authorized change no longer matches the original JSON.');
    return target.target.row.node;
  };
  const statementPointer = rulePointer + '/statement';
  const governorPointer = rulePointer + '/governingDecision';
  const decisionsPointer = '/developerIntent/decisions';
  const decisions = nodeAt(decisionsPointer);
  const last = decisions.children?.at(-1);
  if (decisions.type !== 'array' || !last)
    throw new Error('Existing developer decision declarations are required.');
  const addedPointer = decisionsPointer + '/' + decisions.children!.length;
  const affected = [
    statementPointer,
    governorPointer + '/decisionId',
    governorPointer + '/revision',
    addedPointer,
  ];
  const edits = [
    ...[
      [statementPointer, change.statement],
      [governorPointer + '/decisionId', decision.id],
      [governorPointer + '/revision', decision.revision],
    ].map(([pointer, value]) => {
      const { offset, length } = nodeAt(pointer as string);
      return {
        start: model.offset + offset,
        end: model.offset + offset + length,
        text: JSON.stringify(value),
      };
    }),
    {
      start: model.offset + last.offset + last.length,
      end: model.offset + last.offset + last.length,
      text:
        ',\n      ' +
        JSON.stringify({
          ...decision,
          classification: 'developerIntent',
          targetRuleIds: [change.ruleId],
        }),
    },
  ].sort((a, b) => b.start - a.start);
  const candidateText = edits.reduce(
    (text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end),
    model.text,
  );
  const original = context.parentResponse.data;
  const response = {
    responseType: reconciliationResponseContract.responseType,
    formatVersion: reconciliationResponseContract.formatVersion,
    requestId: request.requestId,
    provider: deterministicProvider,
    decisionReconciliationResults: [
      {
        ...governor,
        outcome: 'applied',
        affectedModelLocations: affected,
        reason:
          'Applied the explicitly approved replacement statement and linked its successor decision.',
      },
    ],
    modelChangeTraceability: [
      {
        changeSummary:
          'Replace the requirement statement, update its governing decision and append the approved successor.',
        originalModelLocations: [statementPointer, ...affected.slice(1, 3)],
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
