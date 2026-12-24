import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { linkedModelOffset } from '../../core/model/model-link';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { isObject, strings } from '../../core/ai-workspace/artifact-json';
import { candidatePointer } from '../../core/ai-workspace/candidate-review/candidate-inspection';
import type { EvolutionChange } from '../../core/ai-workspace/reconciliation/evolution-request';
import { assessmentStatuses } from '../../core/ai-workspace/reconciliation-review/review-export';
import type { ModelElement } from '../../core/model/element-index';
import { entries, rawValue, valueLabel, type JsonNode } from '../../core/model/json-model';
import { SemanticModel } from '../../core/model/semantic-model';
import { readableStatus } from '../../core/model/model-presentation';
import { requestProjectDownload } from '../../shared/project-download';
import { FeatureEvolutionStore } from './feature-evolution-store';

const semanticSections = [
  ['useCaseModel', 'Use cases'],
  ['conceptualModel', 'Conceptual model'],
  ['behaviourModel', 'Behaviour model'],
  ['businessRules', 'Business rules'],
  ['externalContracts', 'External contracts'],
  ['developerIntent', 'Developer intent'],
  ['functionalVerificationModel', 'Functional verification'],
] as const;

const verificationGroups = [
  { relation: 'direct', label: 'Directly related – Review required' },
  { relation: 'indirect', label: 'Indirectly related – Review candidates' },
  { relation: 'other', label: 'Other existing verification scenarios' },
] as const;

function property(node: JsonNode | undefined, key: string): JsonNode | undefined {
  if (!node) return undefined;
  const found = [...entries(node)].filter((entry) => entry.key === key);
  return found.length === 1 ? found[0]?.node : undefined;
}

function records(value: unknown) {
  return Array.isArray(value) ? value.filter(isObject) : [];
}

@Component({
  selector: 'studio-feature-designer',
  imports: [RouterLink],
  templateUrl: './feature-designer.html',
  styleUrl: './feature-designer.scss',
})
export class FeatureDesigner {
  protected readonly flow = inject(FeatureEvolutionStore);
  protected readonly requirementDraft = computed(() => {
    const draft = this.flow.draft();
    return draft && 'ruleId' in draft.change ? { ...draft, change: draft.change } : null;
  });
  protected changeIdentifier(change: EvolutionChange): string {
    return 'ruleId' in change ? change.ruleId : change.workflow.id;
  }
  protected readonly models = this.flow.projects.models;
  private readonly index = inject(SemanticModel).index;
  protected readonly assessmentStatuses = assessmentStatuses;
  protected readonly raw = rawValue;
  protected readonly status = readableStatus;
  protected readonly verificationCount = computed(
    () =>
      this.index()?.elements.filter(
        ({ category, context }) => category === 'Verification test' && context === 'current',
      ).length ?? 0,
  );
  protected readonly verificationReview = computed(() => {
    const draft = this.flow.draft();
    if (!draft?.review || !draft.request || !draft.impact) return [];
    const rows = draft.request.intent.context.candidate.rowsByOffset;
    const relationships = new Map(
      draft.impact.verification.flatMap(({ candidate }) => {
        const row = rows.get(candidate.element.node.offset);
        return row ? [[candidatePointer(row), candidate] as const] : [];
      }),
    );
    const successor = draft.request.evolution?.decision;
    const scenarios = draft.review.analysis.scenarios.map((scenario) => {
      const impact = scenario.beforeLocation
        ? relationships.get(scenario.beforeLocation)
        : undefined;
      const governor = scenario.governing;
      return {
        ...scenario,
        relation: impact?.classification ?? 'other',
        distance: impact?.distance,
        successorGoverns:
          !!governor &&
          governor.decisionId === successor?.id &&
          governor.revision === successor.revision,
      };
    });
    return verificationGroups.map((group) => ({
      ...group,
      scenarios: scenarios.filter(({ relation }) => relation === group.relation),
    }));
  });
  protected readonly sections = computed(() =>
    semanticSections.flatMap(([key, label]) => {
      const node = property(this.models.model()?.root, key);
      return node && (node.type === 'object' || node.type === 'array')
        ? [{ key, label, node }]
        : [];
    }),
  );
  protected readonly section = linkedSignal(
    () => this.sections().find((item) => item.key === 'businessRules') ?? this.sections()[0],
  );
  protected readonly elements = computed(
    () =>
      this.index()?.elements.filter(
        (item) => item.section === this.section()?.key && item.context === 'current',
      ) ?? [],
  );
  protected readonly selected = linkedSignal<readonly ModelElement[], ModelElement | null>({
    source: this.elements,
    computation: (elements, previous) =>
      elements.includes(previous?.value!) ? previous!.value : null,
  });
  protected readonly editing = signal(false);
  protected readonly feature = computed(() => {
    const model = this.models.model();
    const metadata = property(model?.root, 'metadata');
    const scope = property(model?.root, 'featureScope');
    const read = (node: JsonNode | undefined) => model && node && valueLabel(model, node);
    return {
      id: read(property(scope, 'identifier') ?? property(metadata, 'featureIdentifier')),
      name: read(property(scope, 'name') ?? property(metadata, 'feature')),
      source: read(property(metadata, 'sourceTechnology')),
      target: read(property(metadata, 'targetTechnology')),
      status: read(property(metadata, 'status')),
    };
  });
  protected readonly rule = computed(() => {
    const element = this.selected();
    const index = this.index();
    if (!element || !index || element.category !== 'Business rule') return null;
    const bound = index.outgoing(element);
    const governance = bound.find(({ property }) => property === 'decisionId');
    const statement = property(element.node, 'statement')?.value;
    const scope = property(element.node, 'scopeTarget')?.value;
    return {
      element,
      governance,
      statement: typeof statement === 'string' ? statement : '',
      scope: typeof scope === 'string' ? scope : '',
      sourceReferences: bound.filter(({ property }) => property === 'sourceModelReferences'),
      verification: index
        .incoming(element)
        .flatMap(({ sources }) =>
          sources.filter(({ category }) => category === 'Verification test'),
        ),
      supported:
        governance?.resolution === 'resolved' &&
        property(element.node, 'classification')?.value === 'developerIntent',
    };
  });
  protected readonly context = computed(() => {
    const record = this.models.activeAdoption();
    const model = this.models.model();
    const scope = property(model?.root, 'featureScope');
    const declarations =
      property(model?.root, 'openQuestions')?.children ??
      property(scope, 'openQuestions')?.children ??
      [];
    if (!record)
      return {
        questions: [],
        declarations,
        evidence: [],
        additional: [],
        limitations: [],
        notes: [],
      };
    const original = record.originalResponse.data;
    const review = record.review.data;
    const issues = isObject(review['unresolvedIssues']) ? review['unresolvedIssues'] : {};
    return {
      questions: records(original['unresolvedQuestions']),
      declarations,
      evidence: records(issues['originalEvidenceRequestTracking']),
      additional: records(original['additionalEvidenceRequests']),
      notes: isObject(issues['reviewNotes']) ? Object.entries(issues['reviewNotes']) : [],
      limitations: [
        ...new Set(
          [original['knownLimitations'], review['knownLimitations']].flatMap((value) =>
            strings(value) ? value : [],
          ),
        ),
      ],
    };
  });

  private readonly params = inject(ActivatedRoute, { optional: true })?.snapshot;
  protected readonly ticket = this.flow.planning.capture(this.params?.queryParams);
  protected readonly planned = computed(() =>
    this.ticket ? this.flow.planning.resolve(this.ticket) : null,
  );

  constructor() {
    const offset = linkedModelOffset(this.params?.queryParamMap, this.models.revision(), 'element');
    const target = this.index()?.elements.find((value) => value.identityOffset === offset);
    if (!target && this.params?.queryParamMap.get('section') === 'functionalVerificationModel') {
      const verification = this.sections().find(
        (value) => value.key === 'functionalVerificationModel',
      );
      if (verification) this.section.set(verification);
    }
    if (target) {
      const section = this.sections().find((value) => value.key === target.section);
      if (section) {
        this.section.set(section);
        this.choose(target);
      }
    }
    const change = this.planned()?.item;
    if (
      change?.target &&
      change.operation === 'Modify existing business rule' &&
      this.rule()?.element.identifier === change.target.id &&
      this.rule()?.supported &&
      !this.flow.draft()
    )
      this.editing.set(true);
  }

  protected choose(element: ModelElement): void {
    this.selected.set(element);
    this.editing.set(false);
  }

  protected createDraft(statement: string, rationale: string): void {
    const rule = this.rule();
    if (
      rule &&
      this.flow.start(
        {
          ruleId: rule.element.identifier,
          statement,
          rationale,
          scope: rule.scope,
        },
        this.ticket,
      )
    )
      this.editing.set(false);
  }

  protected save(): void {
    void this.flow.projects.save(requestProjectDownload);
  }
}
