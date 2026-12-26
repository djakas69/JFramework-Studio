import { rawValue, type LoadedModel } from '../model/json-model';
import { buildSemanticIndex } from '../model/semantic-index';
import {
  featureOf,
  currentPlan,
  linkKey,
  type BusinessRequest,
  type Planning,
} from '../planning/change-plan';
import type { ModelSessionSnapshot } from '../model/model-revision';
import { choices, origin, response, type Design } from '../solution-design/design';
import { digest, planningScope } from '../solution-design/context';
import { unanswered, type Portfolio } from '../visual-system/design';
import { designInput, lookup, verifyScope, protect, type Origin } from './visual-input';
import { filterSpecification as safe } from './filter';

export interface Context {
  projectId: string;
  model: ModelSessionSnapshot;
  planning?: Planning;
  designs?: readonly Design[];
  visualDesigns?: Portfolio;
}
export interface Scope {
  visual?: Origin;
  requestId: string;
  items: string[];
  elements: string[];
  exclusions: string;
  assessment: string;
  criteria: string;
  notes: string;
}
export function emptyScope(): Scope {
  return {
    requestId: '',
    items: [],
    elements: [],
    exclusions: '',
    assessment: '',
    criteria: '',
    notes: '',
  };
}
export function current(context: Context) {
  const revision = context.model.history[(context.model.active ?? 0) - 1];
  if (!revision) throw Error('Open a working revision.');
  return revision;
}
export function selectedContext(context: Context, scope: Scope) {
  const business = context.planning?.requests.find((b) => b.id === scope.requestId);
  const plan = business?.plan;
  const items = plan?.items.filter((i) => scope.items.includes(i.id)) ?? [];
  if (scope.items.length !== new Set(scope.items).size) throw Error('Repeated plan item.');
  if (
    (scope.requestId && (!business || !plan || !items.length)) ||
    items.length !== scope.items.length ||
    (!items.length && !scope.elements.length && !scope.visual)
  )
    throw Error('Select at least one valid plan item or model declaration.');
  const dependencies = [
    ...new Map(
      items.flatMap((i) => planningScope(business!, i).dependencies).map((i) => [i.id, i]),
    ).values(),
  ].filter((i) => !items.includes(i));
  const included = [...items, ...dependencies];
  const designs = (context.designs ?? []).filter(
    (d) => origin(d).planId === plan?.id && included.some((i) => i.id === origin(d).itemId),
  );
  const neighbouring =
    plan?.items.filter(
      (i) =>
        !included.includes(i) &&
        (i.dependencies.some((dep) => included.some((v) => v.id === dep)) ||
          (!!i.target && plan.selected.some((link) => linkKey(link) === linkKey(i.target!))) ||
          i.operation === 'Review verification scenario'),
    ) ?? [];
  // Contract 0.1 depends on this projection and its property order. Do not
  // serialize the whole plan twice or infer ordering from checkbox clicks.
  const planning = {
    neighbouring,
    business: business ? { ...business, plan: undefined } : null,
    plan: plan ? { ...plan, items } : null,
    dependencies,
    solutions: designs.map((d) => ({
      origin: origin(d),
      request: d.request.sha256,
      responses: d.responses.map((a) => a.sha256),
      manual: d.manual,
      reviews: d.reviews,
      incorporated: d.incorporated,
    })),
  };
  return { business, plan, items, dependencies, designs, planning };
}

export function elements(model: LoadedModel) {
  return buildSemanticIndex(model).elements.filter(
    (e) => e.context === 'current' && e.identityProperty === 'id',
  );
}
type Declaration = Record<string, unknown>;
function object(value: unknown): Declaration {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Declaration) : {};
}
function phrase(...values: unknown[]) {
  return values.find((v): v is string => typeof v === 'string' && !!v.trim()) ?? '';
}
function values(value: unknown) {
  return Array.isArray(value) ? value : [];
}
function ids(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(ids);
  return Object.values(object(value)).flatMap(ids);
}
export function protectedText(text: string) {
  const filtered = safe(text) as string;
  if (filtered !== text.replaceAll('\r\n', '\n'))
    throw Error('Remove sensitive values and runtime addresses from developer input.');
  return text.trim();
}
export async function prepare(context: Context, scope: Scope) {
  if (
    !scope ||
    !Array.isArray(scope.items) ||
    !Array.isArray(scope.elements) ||
    typeof scope.requestId !== 'string' ||
    scope.items.some((id) => !phrase(id)) ||
    scope.elements.some((id) => !phrase(id))
  )
    throw Error('Invalid scope.');
  const visual = scope.visual ? await designInput(context, scope.visual) : undefined;
  if (scope.visual && visual) {
    const { d, v } = lookup(context.visualDesigns, scope.visual);
    verifyScope(scope, d, v);
    if (!visual.approved)
      throw Error(
        'Requires approval of this exact complete saved design, with no withheld constraints.',
      );
  }
  const revision = current(context),
    model = revision.model,
    feature = featureOf(model);
  if (!feature) throw Error('Missing feature identifier.');
  const { business, plan, items, dependencies, designs, planning } = selectedContext(
    context,
    scope,
  );
  for (const field of [scope.assessment, scope.notes, scope.criteria, scope.exclusions])
    protectedText(field);
  const root = object(JSON.parse(rawValue(model, model.root))),
    featureScope = object(root['featureScope']),
    metadata = object(root['metadata']);
  const index = buildSemanticIndex(model);
  const all = index.elements.filter((e) => e.context === 'current' && e.identityProperty === 'id');
  // Parse only requested declaration fragments once. The existing semantic index owns identity.
  const cache = new Map<number, Declaration>();
  function nodeData(node: (typeof all)[number]) {
    const found = cache.get(node.identityOffset);
    if (found) return found;
    const data = object(JSON.parse(rawValue(model, node.node)));
    cache.set(node.identityOffset, data);
    return data;
  }
  const byId = new Map<string, typeof all>();
  for (const e of all) {
    const group = byId.get(e.identifier) ?? [];
    group.push(e);
    byId.set(e.identifier, group);
  }
  const explicit = all.filter((e) => scope.elements.includes(e.identifier));
  if (
    explicit.length !== scope.elements.length ||
    new Set(explicit.map((e) => e.identifier)).size !== explicit.length
  )
    throw Error('Invalid or ambiguous declaration selection.');
  const targets = [
    ...(plan?.selected ?? []),
    ...[...items, ...dependencies].flatMap((i) => (i.target ? [i.target] : [])),
  ];
  const inScope = new Set(explicit);
  const missing: string[] = [];
  for (const link of targets) {
    const matches = (byId.get(link.id) ?? []).filter(
      (e) => linkKey({ id: e.identifier, category: e.category }) === linkKey(link),
    );
    if (matches.length === 1) inScope.add(matches[0]!);
    else missing.push(link.id);
  }
  const relevant = new Set(inScope);
  // Verification and decision records may declare their basis as a plain identifier.
  for (const e of all)
    if (
      e.category === 'Developer decision' &&
      [...inScope].some((v) => ids(nodeData(v)['governingDecision']).includes(e.identifier))
    )
      relevant.add(e);
  for (const e of relevant) {
    for (const ref of index.outgoing(e))
      if (ref.kind === 'semantic' && ref.target) relevant.add(ref.target);
    for (const child of all) if (child.path.startsWith(e.path + '[')) relevant.add(child);
  }
  for (const e of relevant) {
    const link = object(nodeData(e)['governingDecision']);
    for (const decision of all)
      if (decision.category === 'Developer decision' && decision.identifier === link['decisionId'])
        relevant.add(decision);
  }
  const scenarios = all.filter(
    (e) =>
      e.section === 'functionalVerificationModel' &&
      (relevant.has(e) ||
        ids(nodeData(e)['basis']).some((id) => [...relevant].some((v) => v.identifier === id))),
  );
  for (const e of scenarios) relevant.add(e);
  const declarations = [...relevant].map((e) => ({
    id: e.identifier,
    category: e.category,
    path: e.path,
    offset: e.identityOffset,
    node: e.node.offset,
    statement: nodeData(e),
  }));
  const findings: {
    area: string;
    state: 'Satisfied' | 'Blocking' | 'Advisory' | 'Unknown';
    message: string;
    source: string;
  }[] = [];
  function check(area: string, ok: boolean, message: string, source: string) {
    findings.push({ area, state: ok ? 'Satisfied' : 'Blocking', message, source });
  }
  const featureId = feature.id;
  // Source facts can supply context. Explicit execution targets must be normative.
  const scopedIds = new Set(declarations.map((d) => d.id));
  check(
    'Identity',
    scopedIds.size === declarations.length &&
      [...scopedIds].every((id) => byId.get(id)?.length === 1),
    'Require unique identifiers for all scoped declarations.',
    featureId,
  );
  for (const ref of index.references) {
    if (ref.kind !== 'semantic' || !ref.sources.some((e) => relevant.has(e)) || ref.target)
      continue;
    check(
      'Dependency',
      false,
      'Resolve ' + ref.property + ' · ' + String(ref.identifier) + ' (' + ref.resolution + ')',
      ref.sources[0]!.identifier,
    );
  }

  check(
    'Scope',
    !!items.length || !!explicit.length || !!visual,
    'Explicit item or declaration boundary',
    plan?.id ?? featureId,
  );
  check(
    'Integrity',
    !missing.length && (!plan || (currentPlan(plan, context.model) && plan.feature === featureId)),
    'Plan revision and references must be current. ' + missing.join(', '),
    plan?.id ?? featureId,
  );
  const designsUsed = [];
  if (business?.status === 'Closed')
    check('Lifecycle', false, 'Closed planning records are historical.', business.id);
  if (plan)
    for (const other of plan.items) {
      if ([...items, ...dependencies].includes(other) || other.status === 'Withdrawn') continue;
      const overlaps =
        other.dependencies.some((id) => items.some((i) => i.id === id)) ||
        (other.target && [...relevant].some((v) => v.identifier === other.target?.id));
      if (overlaps)
        findings.push({
          area: 'Related plan item',
          state: scope.assessment ? 'Advisory' : 'Unknown',
          message:
            other.operation +
            ' · ' +
            other.proposal +
            ' · Assess whether this adjacent item belongs in scope.',
          source: other.id,
        });
    }
  for (const d of designs) {
    const o = origin(d);
    const item = plan!.items.find((i) => i.id === o.itemId)!;
    const fresh =
      o.revision === revision.id &&
      o.modelSha256 === (await digest(model.text)) &&
      o.planningSha256 === (await digest(JSON.stringify(planningScope(business!, item))));
    const incorporated = d.reviews.filter((r) => d.incorporated.includes(r.id));
    for (const chosen of incorporated) {
      const last = [...d.reviews]
        .reverse()
        .find((r) => r.source === chosen.source && r.alternative === chosen.alternative);
      if (last !== chosen)
        check(
          'Technical decision',
          false,
          'An incorporated preference has a later review. Reconcile this planning link.',
          o.designId,
        );
    }
    if (d.incorporated.length)
      check('Integrity', fresh, 'Revalidate incorporated design against this scope.', o.designId);
    for (const review of d.reviews) {
      const option = choices(d).find(
        (c) => c.source === review.source && c.option.id === review.alternative,
      )!.option;
      const file = d.responses.find((a) => response(a).responseId === review.source);
      designsUsed.push({
        origin: o,
        requestSha256: d.request.sha256,
        responseSha256: file?.sha256,
        review,
        option,
        incorporated: d.incorporated.includes(review.id),
        fresh,
        authority: 'Planning advice only',
        unverifiedFindings: file ? response(file).findings : [],
      });
    }
  }
  const requirements: {
    id: string;
    category: string;
    statement: string;
    authority: string;
    source: string;
    governingDecision: unknown;
    related: string[];
    verification: string[];
    dependencies: string[];
    review: string;
  }[] = [];
  for (const entry of declarations) {
    const row = entry.statement;
    if (entry.category !== 'Business rule' && entry.category !== 'Workflow') continue;
    const decision = object(row['governingDecision']);
    const approved =
      !!phrase(decision['decisionId']) &&
      Number.isSafeInteger(decision['revision']) &&
      declarations.some(
        (d) =>
          d.category === 'Developer decision' &&
          d.id === decision['decisionId'] &&
          d.statement['revision'] === decision['revision'] &&
          d.statement['status'] === 'Approved' &&
          (!d.statement['featureId'] || d.statement['featureId'] === feature.id),
      );
    const statement = phrase(row['statement'], row['description']);
    const adopted = row['classification'] === 'developerIntent' && approved && !!statement;
    if (
      row['classification'] === 'developerIntent' &&
      approved &&
      entry.category === 'Business rule'
    ) {
      const source = declarations.find((d) => d.id === decision['decisionId'])!;
      const governed = ids(source.statement['targetRuleIds']);
      check(
        'Decision scope',
        !governed.length || governed.includes(entry.id),
        'Governing approval must name the current rule when target identifiers are supplied.',
        entry.id,
      );
    }
    if (row['classification'] === 'developerIntent' && decision['decisionId'])
      findings.push({
        area: 'Decision binding',
        state: approved ? 'Satisfied' : 'Blocking',
        source: String(decision['decisionId']),
        message:
          'Check exact decision revision ' + String(decision['revision']) + ' for ' + entry.id,
      });
    const existing =
      row['classification'] === 'authoritativeRequirement' &&
      !!statement &&
      !row['governingDecision'];
    if (explicit.some((e) => e.identifier === entry.id))
      check(
        'Authority',
        adopted || existing,
        'Selected rule or workflow must have normative authority.',
        entry.id,
      );
    if (row['classification'] === 'developerIntent')
      check(
        'Governing decision',
        adopted,
        'Require an approved decision at the declared revision and an adopted statement.',
        entry.id,
      );
    if (!adopted && !existing) continue;
    requirements.push({
      id: 'REQ-' + entry.id,
      category: entry.category,
      statement,
      authority: adopted ? 'Approved and adopted target' : 'Existing authoritative requirement',
      source: entry.id,
      governingDecision: row['governingDecision'] ?? null,
      related: declarations
        .filter((d) => d.id !== entry.id && ids(row).includes(d.id))
        .map((d) => d.id),
      verification: scenarios
        .filter((s) => ids(nodeData(s)['basis']).includes(entry.id))
        .map((e) => e.identifier),
      dependencies: [],
      review: 'Model declaration',
    });
  }
  const authoritative = [...requirements];
  for (const row of declarations) {
    const data = row.statement;
    if (
      row.category === 'Business rule' &&
      data['classification'] === 'developerIntent' &&
      data['constraintCategory']
    )
      check(
        'Scope preservation',
        !!phrase(data['scopeTarget']),
        'Keep the original declared boundary of each constraint.',
        row.id,
      );
    if (row.category === 'Developer decision' && data['status'] !== 'Approved')
      check(
        'Decision status',
        false,
        'Resolve or exclude a pending decision in the originating workspace.',
        row.id,
      );
  }
  for (const row of declarations) {
    const definition = row.statement;
    // A selected source sequence still needs an authoritative target.
    if (row.category === 'Workflow')
      check(
        'Workflow',
        Array.isArray(definition['nodes']) &&
          values(definition['nodes']).length > 0 &&
          values(definition['transitions']).length > 0,
        'An observed sequence cannot supply missing target transitions.',
        row.id,
      );
    if (row.category === 'Business rule' && definition['constraintCategory'])
      findings.push({
        area: 'Declared constraint',
        state: 'Advisory',
        message: phrase(definition['scopeTarget']) + ' · ' + phrase(definition['statement']),
        source: row.id,
      });
    for (const q of [
      ...values(definition['openQuestions']),
      ...values(definition['unresolvedDependencies']),
    ])
      check('Scoped unknown', false, JSON.stringify(q), row.id);
  }
  for (const r of authoritative)
    if (
      !phrase(declarations.find((e) => e.id === r.source)?.statement['scopeTarget']) &&
      r.category === 'Business rule'
    )
      check('Boundary', false, 'Missing explicit rule boundary.', r.source);

  check(
    'Requirements',
    !!authoritative.length,
    'A descriptive fact or proposal alone cannot establish a requirement.',
    featureId,
  );
  for (const item of [...items, ...dependencies]) {
    const result = item.result && context.model.history[item.result.revision - 1]?.adoption;
    const reference = result?.reconciliation.evolution?.planning;
    const adopted =
      !!result &&
      result.id === item.result?.adoption &&
      reference?.itemId === item.id &&
      reference.planId === plan!.id &&
      reference.requestId === business!.id;
    if (item.result) {
      let parent: number | null = revision.id;
      while (parent && parent !== item.result.revision)
        parent = context.model.history[parent - 1]!.parent;
      check(
        'Integrity',
        parent === item.result.revision,
        'Adopted result must belong to this working lineage.',
        item.id,
      );
    }
    check(
      'Item status',
      !['Deferred', 'Withdrawn'].includes(item.status),
      'Select an active planning item.',
      item.id,
    );
    const relatedScenarios = scenarios.filter(
      (s) =>
        item.target &&
        (item.target.id === s.identifier || ids(nodeData(s)['basis']).includes(item.target.id)),
    );
    const known = item.solution === 'Known solution';
    const technical =
      item.operation === 'Resolve technical decision' ||
      item.solution === 'Requires technical research';
    requirements.push({
      id: 'REQ-' + item.id,
      category: item.operation,
      statement: item.proposal,
      authority: known ? 'Proposed implementation' : 'Unresolved requirement',
      source: item.id,
      governingDecision: null,
      related: item.target ? [item.target.id] : [],
      verification: relatedScenarios.map((s) => s.identifier),
      dependencies: item.dependencies,
      review: item.status,
    });
    check(
      technical ? 'Technical decision' : 'Business decision',
      known,
      item.question || item.decision || item.proposal,
      item.id,
    );
    if (!known && item.question && item.decision)
      check(technical ? 'Technical decision' : 'Business decision', false, item.decision, item.id);
    else if (item.decision)
      check(
        technical ? 'Technical decision' : 'Business decision',
        known && adopted,
        item.decision,
        item.id,
      );
    if (item.operation === 'Review verification scenario')
      check('Verification extension', adopted, item.proposal, item.id);
    else
      check(
        'Semantic adoption',
        adopted,
        'Controlled adoption required for ' + item.proposal,
        item.id,
      );
    for (const id of item.dependencies)
      check(
        'Dependency',
        !!plan?.items.find((i) => i.id === id)?.result,
        'Prerequisite for ' + item.id,
        id,
      );
    if (!known || item.research === 'Awaiting evidence')
      check(
        'Evidence',
        false,
        item.evidence || item.question || 'Research evidence required.',
        item.id,
      );
  }
  for (const d of designsUsed) {
    requirements.push({
      id: 'REC-' + d.review.id,
      category: 'Solution design',
      statement: d.option.approach,
      authority: 'Technical recommendation',
      source: d.origin.designId,
      governingDecision: null,
      related: d.option.modelReferences,
      verification: [],
      dependencies: d.option.dependencies,
      review: d.review.decision,
    });
    if (d.incorporated) {
      findings.push({
        area: 'Planning preference',
        state: 'Advisory',
        message: d.review.rationale,
        source: d.review.id,
      });
      for (const question of [
        ...d.option.questions,
        ...d.option.requiredDecisions,
        ...d.option.evidenceNeeds,
      ])
        check('Technical decision', false, question, d.review.id);
    }
  }
  const corrections = [];
  let active: number | null = revision.id;
  while (active) {
    const row: ModelSessionSnapshot['history'][number] = context.model.history[active - 1]!;
    const reviews = row.adoption?.review.data['functionalVerification'];
    for (const v of values(reviews)) {
      const review = object(v);
      if (review['status'] === 'Needs correction')
        corrections.push({
          revision: active,
          review,
          applicable: scenarios.some((e) => e.identifier === review['id']),
        });
    }
    active = row.parent;
  }
  const verification = scenarios.map((e) => {
    const v = nodeData(e);
    return {
      id: e.identifier,
      objective: v['scenario'],
      basis: v['basis'],
      requirements: requirements
        .filter((r) => r.verification.includes(e.identifier))
        .map((r) => r.id),
      preconditions: v['preconditions'] ?? null,
      expectedBehaviour: v['expectedBehaviour'] ?? null,
      polarity: v['polarity'] ?? null,
      evidence: v['requiredEvidence'] ?? null,
      executionStatus: v['status'] ?? null,
    };
  });
  for (const r of authoritative) {
    const covered = verification.filter((v) => v.requirements.includes(r.id));
    check(
      'Functional verification',
      ['positive', 'negative'].every((kind) =>
        covered.some(
          (v) =>
            v.polarity === kind &&
            phrase(v.objective) &&
            phrase(v.expectedBehaviour) &&
            ids(v.evidence).length &&
            ids(v.preconditions).length,
        ),
      ),
      'Explicit positive and negative scenarios with preconditions, expectations and evidence are required.',
      r.source,
    );
  }
  for (const correction of corrections)
    if (correction.applicable)
      check(
        'Verification correction',
        false,
        'Outstanding verification correction ' + correction.review['id'],
        String(correction.review['id']),
      );
  const questions = [
    ...all.filter((e) => e.category === 'Open question').map(nodeData),
    ...values(featureScope['openQuestions']),
    ...values(root['openQuestions']),
  ];
  for (const q of new Set(questions.map((q) => JSON.stringify(q)))) {
    const question = JSON.parse(q);
    if (['Resolved', 'Closed'].includes(String(object(question)['status']))) continue;
    const related = ids(question).some((v) => [...relevant].some((e) => v.includes(e.identifier)));
    findings.push({
      area: 'Open question',
      state: related ? 'Blocking' : scope.assessment ? 'Advisory' : 'Unknown',
      message: q,
      source: featureId,
    });
  }
  if (business) {
    check(
      'Business decision',
      business.solution === 'Known solution',
      business.question || business.decision || business.title,
      business.id,
    );
    for (const q of [plan?.questions, plan?.decisions, plan?.researchNeeds].filter(Boolean))
      check('Planning', false, String(q), plan!.id);
  }
  const technology = {
    source: featureScope['sourceTechnology'] ?? metadata['sourceTechnology'],
    target: featureScope['targetTechnology'] ?? metadata['targetTechnology'],
  };
  check(
    'Technical decision',
    !!phrase(technology.target),
    'Target technology must be declared.',
    featureId,
  );
  check(
    'Constraints',
    !!scope.exclusions.trim() && !!scope.assessment.trim(),
    'Record exclusions and assess applicable constraints, decisions and unknowns.',
    featureId,
  );
  check(
    'Evidence',
    !!verification.length,
    'Supply scoped verification evidence requirements.',
    featureId,
  );
  check(
    'Dependencies',
    !index.references.some(
      (r) => r.kind === 'semantic' && r.sources.some((e) => relevant.has(e)) && !r.target,
    ),
    'Resolve scoped semantic references.',
    featureId,
  );
  if (!items.length)
    check(
      'Technical decision',
      !!phrase(featureScope['objective']) && !!phrase(technology.source),
      'Declare feature objective and technology boundary.',
      featureId,
    );
  for (const entry of explicit)
    if (!['Workflow', 'Business rule', 'Verification test'].includes(entry.category))
      findings.push({
        area: 'Scope assessment',
        state: scope.assessment ? 'Advisory' : 'Unknown',
        message: 'Context only. Confirm applicability of ' + entry.identifier,
        source: entry.identifier,
      });
  const planningLinks = designs.map((d) => ({
    id: origin(d).designId,
    item: origin(d).itemId,
    request: d.request.sha256,
    responses: d.responses.map((a) => a.sha256),
    incorporated: d.incorporated,
  }));
  // Include unresolved prerequisites in the gate. An outstanding sibling
  // cannot make a completed review appear outstanding on the selected item.
  const scopedItems = [...items, ...dependencies];
  const pendingVerification =
    plan?.items.filter((i) => i.operation === 'Review verification scenario' && !i.result) ?? [];
  for (const test of pendingVerification) {
    const selected = scopedItems.includes(test);
    const shared =
      test.dependencies.some((id) => scopedItems.some((i) => i.id === id)) ||
      (!!test.target && scenarios.some((s) => s.identifier === test.target?.id));
    const separate = !!test.target && !selected && !shared;
    findings.push({
      area: 'Verification extension',
      state: selected ? 'Blocking' : scope.assessment ? 'Advisory' : 'Unknown',
      message: selected
        ? 'Check outstanding verification extensions in the originating plan.'
        : separate
          ? 'Adjacent scenario outside the selected boundary. Confirm exclusion.'
          : 'Assess whether this adjacent verification extension belongs to the selected scope.',
      source: selected ? plan!.id : test.id,
    });
  }
  const extension = scopedItems.some(
    (i) => i.operation === 'Review verification scenario' && !i.result,
  );
  if (extension)
    check(
      'Verification extension',
      false,
      'Define verification scenarios and required evidence for the proposed behaviour. Existing executions do not cover the extension.',
      plan!.id,
    );
  for (const control of authoritative) {
    const source = declarations.find((d) => d.id === control.source)!.statement;
    for (const dep of values(source['dependencies'])) {
      const id = phrase(dep, object(dep)['id']);
      check(
        'Declared dependency',
        !!id &&
          declarations.some((e) => e.id === id) &&
          !['Pending', 'Unresolved'].includes(String(object(dep)['status'])),
        'Resolve prerequisite ' + (id || 'without an identifier'),
        control.source,
      );
      control.dependencies.push(id || 'Unresolved');
    }
    for (const field of [
      'requiresBusinessDecision',
      'requiresTechnicalDecision',
      'requiresAdoption',
      'requiresResearch',
      'requiresEvidence',
    ]) {
      if (source[field] === true) check('Outstanding decision', false, field, control.source);
    }
  }
  for (const v of verification) {
    check(
      'Verification basis',
      v.requirements.length > 0 && !!phrase(v.objective),
      'Link scenario to a scoped requirement and state its objective.',
      v.id,
    );
    if (['Failed', 'failed', 'Needs correction'].includes(String(v.executionStatus)))
      check(
        'Verification correction',
        false,
        'Resolve declared scenario failure through model review.',
        v.id,
      );
  }
  if (
    !items.length &&
    explicit.some(
      (e) =>
        e.category === 'Verification test' &&
        !authoritative.some((r) => r.verification.includes(e.identifier)),
    )
  )
    check(
      'Verification authority',
      false,
      'Select the requirement governing the verification scenario.',
      featureId,
    );
  const knownGaps = declarations.flatMap((entry) => {
    const statement = entry.statement;
    return [
      'assumptions',
      'limitations',
      'missingEvidence',
      'researchNeeds',
      'unresolvedIssues',
      'unresolvedDecisions',
    ].flatMap((field) =>
      ids(statement[field])
        .filter(Boolean)
        .map((message) => ({ id: entry.id, field, message })),
    );
  });
  for (const gap of knownGaps) {
    const unresolved = [
      'missingEvidence',
      'researchNeeds',
      'unresolvedIssues',
      'unresolvedDecisions',
    ].includes(gap.field);
    findings.push({
      area: gap.field,
      state: unresolved ? 'Blocking' : scope.assessment ? 'Advisory' : 'Unknown',
      message: gap.message,
      source: gap.id,
    });
  }
  const binding = {
    scopeSha256: await digest(JSON.stringify(scope)),
    decisionSources: declarations
      .filter((d) => d.category === 'Developer decision')
      .map((d) => ({ id: d.id, revision: d.statement['revision'], status: d.statement['status'] })),
    reviewArtifacts: corrections.map(
      (c) => context.model.history[c.revision - 1]!.adoption?.review.sha256,
    ),
  };
  if (
    JSON.stringify(
      safe([
        declarations,
        planning,
        designsUsed,
        { technology, objective: featureScope['objective'] },
        corrections,
        findings,
      ]),
    ).includes('[redacted]')
  )
    check(
      'Export boundary',
      false,
      'Sensitive or runtime text was filtered. Review the scoped sources before authorizing.',
      featureId,
    );

  if (visual) {
    const c = visual.proposal.content;
    check(
      'Design binding',
      visual.approved,
      'Exact saved design approval matches this feature, revision and content digest.',
      visual.binding.designId,
    );
    check(
      'Verification',
      !unanswered(scope.criteria) && !unanswered(c.verification),
      'Resolve proposal verification requirements before review.',
      visual.binding.designId,
    );
    check(
      'Design decisions',
      !unanswered(scope.assessment) &&
        !unanswered(scope.exclusions) &&
        !unanswered(c.decisions) &&
        !visual.validation.questions.length,
      'Resolve technical decisions on this exact design.',
      visual.binding.designId,
    );
    const candidates = [...c.components, ...c.relationships];
    for (const n of candidates)
      requirements.push({
        id: 'PROPOSED-' + n.id,
        category: 'Visual design proposal',
        statement: 'purpose' in n ? n.purpose : n.meaning,
        authority: 'Approved design only · no semantic adoption',
        source: n.id,
        governingDecision: null,
        related: 'references' in n ? n.references : [n.from, n.to],
        verification: [],
        dependencies: [],
        review: visual.designReview.status,
      });
    const data = [
      scope,
      requirements,
      declarations,
      verification,
      findings,
      corrections,
      designsUsed,
      planning,
      technology,
    ];
    if (
      JSON.stringify(protect(data)) !== JSON.stringify(data) ||
      JSON.stringify(data).includes('[redacted]')
    )
      check(
        'Export boundary',
        false,
        'Resolve all withheld scoped inputs before review.',
        featureId,
      );
  }
  const ready = findings.every((f) => f.state === 'Satisfied' || f.state === 'Advisory');
  return {
    projectId: context.projectId,
    featureId,
    baseRevision: revision.id,
    revisionTime: revision.timestamp,
    modelSha256: await digest(model.text),
    planningSha256: await digest(JSON.stringify(planning)),
    binding,
    scope,
    ...(visual ? { visual } : {}),
    objective:
      visual?.proposal.content.objective ||
      plan?.objective ||
      business?.description ||
      featureScope['objective'],
    technology,
    proposals:
      business && plan
        ? { business: { ...business, plan: undefined }, plan: { ...plan, items }, dependencies }
        : null,
    declarations,
    requirements,
    designs: designsUsed,
    planningLinks,
    relationships: index.references
      .filter((ref) => ref.kind === 'semantic' && ref.sources.some((e) => relevant.has(e)))
      .map((ref) => ({
        source: ref.sources.map((e) => e.identifier),
        property: ref.property,
        target: ref.identifier,
        resolution: ref.resolution,
      })),
    constraints: declarations
      .filter((d) => d.statement['constraintCategory'] || d.statement['constraintScope'])
      .map((d) => ({
        id: d.id,
        target: d.statement['scopeTarget'],
        scope: d.statement['constraintScope'],
        category: d.statement['constraintCategory'],
      })),
    boundary: {
      included: featureScope['included'],
      excluded: featureScope['excluded'],
      limitations: featureScope['limitations'],
    },

    verification,
    corrections,
    acceptanceCriteria: { text: scope.criteria, status: 'Proposed · unexecuted' },
    findings,
    ready,
  };
}
export type Specification = Awaited<ReturnType<typeof prepare>>;
