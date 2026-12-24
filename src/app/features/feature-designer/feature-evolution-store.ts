import { Injectable, computed, inject, signal } from '@angular/core';
import { importAdoptionReview } from '../../core/ai-workspace/adoption/adoption-input';
import { prepareAdoptionProposal } from '../../core/ai-workspace/adoption/adoption-proposal';
import { deterministicEvolutionText } from '../../core/ai-workspace/reconciliation/deterministic-evolution';
import {
  buildEvolutionRequest,
  type EvolutionChange,
  type RequirementChange,
  type WorkflowChange,
} from '../../core/ai-workspace/reconciliation/evolution-request';
import { isObject } from '../../core/ai-workspace/artifact-json';
import { analyzeReconciliation } from '../../core/ai-workspace/reconciliation-review/review-analysis';
import {
  assessmentStatuses,
  initialAssessment,
  reconciliationReviewExport,
  type Assessment,
  type AssessmentStatus,
} from '../../core/ai-workspace/reconciliation-review/review-export';
import type { ReviewReconciliationRequest } from '../../core/ai-workspace/reconciliation-review/review-request';
import {
  importReviewReconciliationResponse,
  type ReviewReconciliationResponse,
} from '../../core/ai-workspace/reconciliation-review/review-response';
import {
  sameAdoptionBase,
  type AdoptedProjectBase,
  type AdoptionBase,
  type AdoptionProposal,
} from '../../core/model/model-adoption';
import { entries } from '../../core/model/json-model';
import { SemanticModel } from '../../core/model/semantic-model';
import { validateTargetWorkflow, workflowBusinessRules } from '../../core/model/workflow-model';
import { ProjectWorkspaceStore } from '../../core/project/project-workspace-store';
import { projectDependencies } from '../dependencies/dependency-graph-data';
import { analyzeChange } from '../dependencies/impact/change-impact-engine';
import { createProposal, initialDraft } from '../dependencies/impact/change-proposal';
import { workflowImpact } from '../workflow-designer/workflow-impact';

import { PlanningStore, type PlanningTicket } from '../../core/planning/planning-store';

interface Draft {
  readonly ticket?: PlanningTicket;
  readonly base: AdoptedProjectBase;
  readonly captured: AdoptionBase;
  readonly change: EvolutionChange;
  readonly before: string;
  readonly impact?: ReturnType<typeof analyzeChange>;
  readonly workflowImpact?: ReturnType<typeof workflowImpact>;
  readonly request?: ReviewReconciliationRequest;
  readonly review?: {
    readonly response: ReviewReconciliationResponse;
    readonly analysis: ReturnType<typeof analyzeReconciliation>;
  };
  readonly accepted?: AdoptionProposal;
}

@Injectable({ providedIn: 'root' })
export class FeatureEvolutionStore {
  readonly projects = inject(ProjectWorkspaceStore);
  readonly planning = inject(PlanningStore);
  private readonly models = this.projects.models;
  private readonly semantic = inject(SemanticModel);
  private readonly cycle = signal<Draft | null>(null);
  private readonly operation = signal(false);
  private readonly message = signal('');
  private readonly decision = signal<AssessmentStatus>('Not reviewed');
  private readonly verification = signal<Readonly<Record<string, Assessment>>>({});
  private readonly acknowledgment = signal(false);
  private readonly authorization = signal(false);

  readonly busy = this.operation.asReadonly();
  readonly error = this.message.asReadonly();
  readonly adoptedRevision = computed(() => {
    const adoption = this.models.activeAdoption();
    return adoption?.reconciliation.evolution ? adoption.resulting.revisionId : null;
  });
  readonly decisionAssessment = this.decision.asReadonly();
  readonly verificationAssessments = this.verification.asReadonly();
  readonly acknowledged = computed(() => !!this.draft()?.accepted && this.acknowledgment());
  readonly authorized = computed(() => this.acknowledged() && this.authorization());
  readonly draft = computed(() => {
    const draft = this.cycle();
    return draft && this.current(draft) ? draft : null;
  });
  readonly stale = computed(() => !!this.cycle() && !this.draft());
  readonly canStart = computed(
    () =>
      !!this.projects.project() &&
      !!this.models.activeAdoption() &&
      !this.projects.busy() &&
      this.models.status().kind !== 'reading',
  );
  readonly canAccept = computed(() => {
    const draft = this.draft();
    return (
      !this.busy() &&
      !!draft?.review &&
      !draft.accepted &&
      !draft.review.analysis.findings.some(({ severity }) => severity === 'error') &&
      this.decision() === 'Accepted'
    );
  });
  readonly canAdopt = computed(
    () => !this.busy() && !!this.draft()?.accepted && this.acknowledged() && this.authorized(),
  );

  start(change: RequirementChange, ticket?: PlanningTicket): boolean {
    if (this.busy() || !this.canStart())
      return this.fail(
        'Open a project at an adopted working revision before proposing an evolution.',
      );
    if (!change.statement.trim() || !change.rationale.trim() || !change.scope.trim())
      return this.fail('Enter a complete proposed statement, rationale and relevant scope.');
    const rules = this.semantic
      .index()
      ?.elements.filter(
        (item) =>
          item.category === 'Business rule' &&
          item.context === 'current' &&
          item.identifier === change.ruleId,
      );
    const before =
      rules?.length === 1
        ? [...entries(rules[0]!.node)].find(({ key }) => key === 'statement')?.node.value
        : undefined;
    if (typeof before !== 'string')
      return this.fail('Choose a uniquely identified business rule with a requirement statement.');
    return this.begin(change, before, ticket);
  }

  startWorkflow(change: WorkflowChange, ticket?: PlanningTicket): boolean {
    const index = this.semantic.index();
    if (!index) return this.fail('Open a working model before designing a workflow.');
    const findings = validateTargetWorkflow(
      change.workflow,
      new Set(index.elements.map(({ identifier }) => identifier)),
      new Set(workflowBusinessRules(index).map(({ identifier }) => identifier)),
    );
    if (!change.rationale.trim()) findings.push('Enter a rationale for the target workflow.');
    if (findings.length) return this.fail(findings.join(' '));
    if (!this.begin(structuredClone(change), '', ticket)) return false;
    const prior = this.models.activeAdoption()?.review.data['functionalVerification'];
    const previous = Array.isArray(prior) ? prior : [];
    this.verification.set(
      Object.fromEntries(
        previous.flatMap((item) => {
          if (
            !isObject(item) ||
            typeof item['reviewKey'] !== 'string' ||
            typeof item['note'] !== 'string'
          )
            return [];
          const status = assessmentStatuses.find((value) => value === item['status']);
          return status ? [[item['reviewKey'], { status, note: item['note'] }]] : [];
        }),
      ),
    );
    return true;
  }

  private begin(change: EvolutionChange, before: string, ticket?: PlanningTicket): boolean {
    if (ticket) {
      const match = this.planning.resolve(ticket);
      if (
        !match ||
        ('ruleId' in change
          ? match.item.operation !== 'Modify existing business rule' ||
            match.item.target?.id !== change.ruleId
          : match.item.operation !== 'Add target workflow')
      )
        return this.fail(
          'The plan item is stale or no longer eligible. Return to Business Requests.',
        );
    }
    const project = this.projects.project();
    const captured = this.models.adoptionBase();
    const adoption = this.models.activeAdoption();
    if (
      this.busy() ||
      !this.canStart() ||
      !project ||
      !captured.model ||
      captured.revisionId === null ||
      !adoption
    )
      return this.fail(
        'Open a project at an adopted working revision before proposing an evolution.',
      );
    this.cancel();
    this.cycle.set({
      captured,
      ticket,
      before,
      change: Object.freeze({ ...change }),
      base: {
        projectId: project.metadata.id,
        revisionId: captured.revisionId,
        model: captured.model,
        adoption,
      },
    });
    return true;
  }

  analyze(): boolean {
    const draft = this.draft();
    const index = this.semantic.index();
    if (!draft || !index || draft.request || this.busy()) return false;
    const change = draft.change;
    if ('workflow' in change) {
      this.cycle.set({
        ...draft,
        workflowImpact: workflowImpact(index, draft.base.model, change.workflow.businessRuleIds),
      });
      this.message.set('');
      return true;
    }
    const matches = index.elements.filter(
      (item) =>
        item.category === 'Business rule' &&
        item.context === 'current' &&
        item.identifier === change.ruleId,
    );
    if (matches.length !== 1)
      return this.fail('Select a uniquely identified current business rule.');
    const result = createProposal(draft.base.model, matches[0]!, {
      ...initialDraft,
      type: 'modify-rule',
      proposedValue: change.statement,
      description: change.rationale,
    });
    if ('error' in result) return this.fail(result.error);
    this.cycle.set({
      ...draft,
      impact: analyzeChange(index, projectDependencies(index), result.proposal),
    });
    this.message.set('');
    return true;
  }

  approveIntent(): Promise<boolean> {
    const draft = this.draft();
    if ((!draft?.impact && !draft?.workflowImpact) || draft.request || this.busy())
      return Promise.resolve(false);
    return this.run(draft, async () => ({
      ...draft,
      request: await buildEvolutionRequest(draft.base, draft.change, draft.ticket?.origin),
    }));
  }

  reconcile(): Promise<boolean> {
    const draft = this.draft();
    const request = draft?.request;
    if (!draft || !request || draft.review || this.busy()) return Promise.resolve(false);
    return this.run(draft, async () => {
      const response = await importReviewReconciliationResponse(
        new Blob([deterministicEvolutionText(request)], { type: 'application/json' }),
        draft.base.adoption.safeFeature + '.model-evolution-response.v0.1.json',
      );
      return { ...draft, review: { response, analysis: analyzeReconciliation(request, response) } };
    });
  }

  assessDecision(status: string): void {
    const draft = this.draft();
    if (draft?.review && !this.busy() && assessmentStatuses.some((item) => item === status)) {
      this.decision.set(status as AssessmentStatus);
      this.clearAcceptance(draft);
    }
  }

  assessVerification(key: string, status: string): void {
    const supported = assessmentStatuses.find((item) => item === status);
    if (supported) this.updateVerification(key, { status: supported });
  }

  noteVerification(key: string, note: string): void {
    this.updateVerification(key, { note });
  }

  private updateVerification(key: string, patch: Partial<Assessment>): void {
    const draft = this.draft();
    if (!draft?.review?.analysis.scenarios.some((item) => item.reviewKey === key) || this.busy())
      return;
    const previous = this.verification()[key] ?? initialAssessment;
    const next = Object.freeze({ ...previous, ...patch });
    if (next.status === previous.status && next.note === previous.note) return;
    this.verification.update((values) => ({ ...values, [key]: next }));
    this.clearAcceptance(draft);
  }

  acceptReview(): Promise<boolean> {
    const draft = this.draft();
    const request = draft?.request;
    const review = draft?.review;
    if (!draft || !request?.evolution || !review || !this.canAccept())
      return Promise.resolve(false);
    const assessments = { [request.evolution.decision.id]: { status: this.decision(), note: '' } };
    const verification = this.verification();
    return this.run(draft, async () => {
      const exported = await reconciliationReviewExport(
        request,
        review.response,
        review.analysis,
        assessments,
        verification,
        request.evolution!.reviewNotes,
      );
      const input = await importAdoptionReview(
        exported.review.blob,
        exported.review.filename,
        {
          request: request.artifact,
          response: review.response.artifact,
        },
        draft.base,
      );
      if (input.blockers.length) throw new Error(input.blockers.join(' '));
      const accepted = await prepareAdoptionProposal(input, draft.captured);
      return { ...draft, accepted };
    });
  }

  acknowledge(checked: boolean): void {
    if (!this.draft()?.accepted) return;
    this.acknowledgment.set(checked);
    this.authorization.set(false);
  }

  authorize(checked: boolean): void {
    this.authorization.set(checked && !!this.draft()?.accepted && this.acknowledged());
  }

  adopt(): boolean {
    const draft = this.draft();
    if (!draft?.accepted || !this.canAdopt() || (draft.ticket && this.projects.busy()))
      return this.fail(
        'An active reviewed candidate, outstanding issue acknowledgment and explicit replacement authorization are required.',
      );
    const adopted = this.models.adoptReviewedCandidate(
      {
        proposal: draft.accepted,
        outstandingIssuesAcknowledged: this.acknowledged(),
        replacementAuthorized: this.authorized(),
        adoptionAuthorized: this.authorized(),
      },
      draft.base.projectId,
    );
    if (!adopted)
      return this.fail('Adoption was refused. Verify the base revision and candidate review.');
    if (draft.ticket) this.planning.recordAdoption(draft.ticket.origin);
    this.cancel();
    return true;
  }

  cancel(): void {
    this.cycle.set(null);
    this.message.set('');
    this.decision.set('Not reviewed');
    this.verification.set({});
    this.acknowledgment.set(false);
    this.authorization.set(false);
  }

  private current(draft: Draft): boolean {
    return (
      (!draft.ticket || !!this.planning.resolve(draft.ticket)) &&
      draft.base.projectId === this.projects.project()?.metadata.id &&
      sameAdoptionBase(draft.captured, this.models.adoptionBase())
    );
  }

  private clearAcceptance(draft: Draft): void {
    this.cycle.set({ ...draft, accepted: undefined });
    this.acknowledgment.set(false);
    this.authorization.set(false);
  }

  private async run(draft: Draft, action: () => Promise<Draft>): Promise<boolean> {
    this.operation.set(true);
    this.message.set('');
    try {
      const result = await action();
      if (this.cycle() !== draft) return false;
      if (!this.current(draft))
        return this.fail(
          'The active working revision changed. Discard this stale proposal and start again.',
        );
      this.cycle.set(result);
      return true;
    } catch (issue) {
      return (
        this.cycle() === draft &&
        this.fail(issue instanceof Error ? issue.message : 'The evolution operation failed.')
      );
    } finally {
      this.operation.set(false);
    }
  }

  private fail(message: string): false {
    this.message.set(message);
    return false;
  }
}
