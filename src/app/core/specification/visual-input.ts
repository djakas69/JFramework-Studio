import { projectWorkflows } from '../../features/workflow-designer/workflow-projection';
import { workflowText, modelProperty } from '../model/workflow-model';
import { entries } from '../model/json-model';
import type { Context, Scope } from './prepare';
import { filterSpecification } from './filter';
import { digest } from '../solution-design/context';
import { buildSemanticIndex } from '../model/semantic-index';
import { rawValue } from '../model/json-model';
import { designBase } from '../visual-system/design-storage';
import {
  designDigest,
  designStatus,
  latest,
  matchesBase,
  stage,
  validateContent,
  type Draft,
  type Edition,
  type Portfolio,
} from '../visual-system/design';
import {
  projectSystem,
  evidenceAt,
  type Vertex,
  type Connection,
} from '../visual-system/projection';
import { impact } from '../visual-system/design-overlay';

export interface Origin {
  id: string;
  version: number;
}
export interface HistoricalBinding {
  reviews: number;
  planningDigest: string;
}
export function lookup(drafts: Portfolio | undefined, origin: Origin) {
  const d = drafts?.find((d) => d.id === origin.id),
    v = d?.versions.find((v) => v.version === origin.version);
  if (!d || !v) throw Error('Missing saved design version.');
  return { d, v };
}

export function visualScope(d: Draft, v: Edition): Scope {
  const c = v.content;
  const proposals = new Set(c.components.map((n) => n.id));
  const elements = [
    ...new Set([
      ...c.components.flatMap((n) => n.references),
      ...c.relationships.flatMap((e) => [e.from, e.to]).filter((id) => !proposals.has(id)),
    ]),
  ];
  return {
    requestId: c.item ? c.request : '',
    items: c.item ? [c.item] : [],
    elements,
    exclusions: c.exclusions,
    assessment: c.decisions,
    criteria: c.verification,
    notes: '',
    visual: { id: d.id, version: v.version },
  };
}

// The existing workflow projection owns collection precedence and declaration order.
// Exception references stay outside the normal sequence. Never derive edges from position.
function isException(n: ReturnType<typeof projectWorkflows>[number]['nodes'][number]) {
  return /\["(?:exceptionHandling|onUnhandledException|exceptionHandlers)"\]/.test(
    n.sourcePath ?? '',
  );
}
export function semanticFields(
  category: string,
  node: Parameters<typeof workflowText>[0],
  flow?: ReturnType<typeof projectWorkflows>[number],
) {
  const fields: Record<string, unknown> = {};
  const description = (text: string) =>
    /\b(?:(?:access|auth|authentication)[_ -]?token|password|credential|secret|runtime[_ -]?value|session[_ -]?id|api[_ -]?key|token)\s+(?:value\s+)?(?:[\w.-]*\d[\w.-]{5,}|[\w.-]{5,}\d|["'][^"']+["'])/i.test(
      text,
    )
      ? '[redacted]'
      : text;
  const names: Record<string, string[]> = {
    'Technical finding': ['description'],
    Workflow: ['description', 'trigger'],
    'Workflow operation': ['description', 'kind', 'condition'],
    'Workflow activity': ['description', 'kind', 'condition'],
    'Workflow node': ['description', 'kind'],
    'Workflow transition': ['from', 'to', 'condition', 'description'],
  };
  for (const name of names[category] ?? []) {
    const text = workflowText(node, name);
    if (text) fields[name] = description(text);
  }
  if (category === 'Workflow' && flow) {
    const handlers = flow.nodes.filter(isException);
    const references = (items: typeof flow.nodes) => items.map((n) => n.id || null);
    const activities = flow.nodes.filter((n) => !handlers.includes(n));
    if (activities.length) fields['declaredOrder'] = references(activities);
    if (handlers.length)
      fields['exceptionHandlers'] = handlers.map((n) => ({
        id: n.id || null,
        description: description(n.description) || undefined,
      }));
    if (flow.transitions.length)
      fields['transitionIds'] = flow.transitions.map((t) => t.id || null);
    const rules = modelProperty(node, 'businessRuleIds');
    if (rules?.type === 'array')
      fields['businessRuleIds'] = [...entries(rules)].map((e) =>
        typeof e.node.value === 'string' ? e.node.value : null,
      );
  }
  return protect(fields);
}

// Project only the fields needed for the task. Free-text constraints retain their own boundaries.
function statement(v: Vertex, ctx: Context, workflows?: ReturnType<typeof projectWorkflows>) {
  const m = ctx.model.history[(ctx.model.active ?? 0) - 1]!.model;
  const row = v.element ? JSON.parse(rawValue(m, v.element.node)) : {};
  const keep = [
    'statement',
    'governingDecision',
    'scopeTarget',
    'constraintScope',
    'constraintCategory',
    'targetRuleIds',
    'revision',
    'scenario',
    'basis',
    'polarity',
    'preconditions',
    'expectedBehaviour',
    'requiredEvidence',
    'limitations',
    'openQuestions',
    'unresolvedIssues',
    'unresolvedDependencies',
  ];
  const original = Object.fromEntries(
    keep.filter((k) => Object.hasOwn(row, k)).map((k) => [k, row[k]]),
  );
  if (workflows && v.element) {
    const handler = workflows.some((flow) =>
      flow.nodes.some((n) => n.sourcePath === v.path && isException(n)),
    );
    Object.assign(
      original,
      semanticFields(
        handler ? 'Workflow activity' : v.category,
        v.element.node,
        workflows.find((f) => f.path === v.path),
      ),
    );
    if (handler) original['role'] = 'Declared exception handler';
  }
  return {
    id: v.id,
    category: v.category,
    title: v.name,
    classification: v.classification,
    authority: v.authority,
    status: v.status,
    path: v.path,
    offset: v.element?.identityOffset,
    original,
    evidencePointerCount: evidenceAt(v).length,
  };
}

export function protect<T>(data: T): T {
  const selected = filterSpecification(data);
  const filter = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(filter);
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, filter(x)]));
    if (typeof v !== 'string') return v;
    return v
      .split('\n')
      .map((line) =>
        /(?:\b(?:Bearer|Basic)\s+[\w+/=.-]{8,}|\b(?:password|token|key|secret|credential|cookie|authorization|bearer|session|signature|secretvalue|api[-_ ]?key|auth|passwd)\b["']?\s*(?:[:=]|is\s+|equals\s+)|[\w+.-]+:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b[a-z]:[\\/]|\\\\[^\\]|(?:^|\s)\/(?:home|Users|mnt|var|etc|opt)\/|\b(?:localhost|[\w.-]+\.(?:internal|lan|local|intranet|corp))\b|\b(?:ghp_|gho_|ghs_|sk-|AKIA|github_pat_|eyJ)[\w.-]{10,})/i.test(
          line,
        )
          ? '[redacted]'
          : line,
      )
      .join('\n');
  };
  return filter(selected) as T;
}

export async function designInput(
  ctx: Context,
  key: Origin,
  historical?: HistoricalBinding,
  format = '0.1',
) {
  const { d, v } = lookup(ctx.visualDesigns, key);
  const base = await designBase(
    ctx.projectId,
    historical ? { ...ctx.model, active: d.revision } : ctx.model,
  );
  if (!matchesBase(d, base) || (!historical && latest(d) !== v))
    throw Error('Outdated design · select the latest saved version on the working revision.');
  const active = ctx.model.history[d.revision - 1]!,
    model = active.model;
  const ctxOnBase = { ...ctx, model: { ...ctx.model, active: d.revision } };
  const index = buildSemanticIndex(model),
    p = projectSystem(model, index),
    c = v.content;
  const request = c.request ? ctx.planning?.requests.find((b) => b.id === c.request) : undefined;
  const count = historical?.reviews ?? v.reviews.length;
  if (!Number.isSafeInteger(count) || count < 0 || count > v.reviews.length)
    throw Error('Invalid review reference.');
  const edition = { ...v, reviews: v.reviews.slice(0, count) };
  const contentDigest = await designDigest(d, v);
  if (
    edition.reviews.some(
      (r) => r.contentDigest !== contentDigest || r.digest !== d.digest || r.version !== v.version,
    )
  )
    throw Error('Review does not match the saved proposal.');
  const report = validateContent(c, p, ctx.planning);
  if (report.errors.length) throw Error('Repair the saved design before handoff.');
  const analysis = impact(p, c);
  const resolve = (id: string) => p.nodes.get(id)?.id ?? 'Unresolved';
  const edge = (row: Connection) => ({
    from: resolve(row.source),
    to: resolve(row.target),
    category: row.type,
    property: row.label,
    orientation: row.undirected ? 'mixed or undirected' : 'declared orientation',
    resolution: row.status,
    location: row.path,
    via: row.via ?? [],
  });
  const workflows = format === '0.2' ? projectWorkflows(model) : undefined;
  const ref = (n: Vertex) => statement(n, ctxOnBase, workflows);
  const references = analysis.listed.map((n) => n.id);
  const binding = {
    ...base,
    designId: d.id,
    version: v.version,
    contentDigest,
    planningDigest:
      historical?.planningDigest ?? (request ? await digest(JSON.stringify(request)) : ''),
  };
  if (c.request ? !/^[a-f0-9]{64}$/.test(binding.planningDigest) : binding.planningDigest !== '')
    throw Error('Invalid planning fingerprint.');
  const origins = { request: c.request, plan: c.plan, item: c.item };
  const observed = analysis.context.filter((v) => v.authority === 'Source fact');
  const targets = analysis.context.filter((v) => v.authority === 'Approved target');
  const unclear = analysis.context.filter((v) => !observed.includes(v) && !targets.includes(v));
  const gaps = [...report.gaps];
  if (!analysis.tests.length)
    gaps.push('No indexed candidate scenario in the bounded neighbourhood.');
  const questions = [
    ...report.questions,
    ...gaps,
    ...c.components.flatMap((n) => [
      ...(!n.inputs.trim() ? [n.id + ' · Which input contract is required?'] : []),
      ...(!n.outputs.trim() ? [n.id + ' · Which output contract is required?'] : []),
    ]),
    ...c.relationships
      .filter((e) => !e.constraints.trim())
      .map((e) => e.id + ' · Which constraints apply to this proposed relationship?'),
  ];
  const missingEvidence = analysis.context.filter((n) => !evidenceAt(n).length).map((n) => n.id);
  const context = {
    binding,
    featureName: JSON.parse(model.text).featureScope?.name,
    origin: origins,
    designReview: { status: designStatus(edition), events: edition.reviews },
    proposal: {
      authority: 'Proposed design only. Never treat this overlay as an adopted declaration.',
      content: c,
    },
    explicitReferences: references,
    observedSourceFacts: observed.map(ref),
    approvedTargets: targets.map(ref),
    otherDeclarations: unclear.map(ref),
    applicableContext: {
      rules: analysis.rules.map(ref),
      developerDecisions: analysis.decisions.map(ref),
      restriction: analysis.rules.some((n) => /logg/i.test(JSON.stringify(ref(n))))
        ? 'Retain the original declared target and feature scope. An approved application logging restriction does not authorize an external integration, transport or store. Obtain separate developer confirmation. A symmetric association implies no call or data flow.'
        : 'Keep approvals within their declared boundaries. Associations alone establish no calls or data flow.',
    },
    structuralImpact: {
      declarations: analysis.context.map((n) => n.id),
      declared: analysis.facts.map(edge),
      derived: analysis.computed.map(edge),
      limited: analysis.limited,
      limits:
        'Existing structural neighbours only. Computed paths are bounded to 3 hops, 80 nodes and 160 edges per reference. Associations and structural reachability establish no runtime consequence.',
    },
    verification: {
      candidates: analysis.tests.map(ref),
      gaps,
      considerations: c.verification,
      execution: 'Scenarios retain their declared statuses. No tests were run by this handoff.',
    },
    unresolved: questions,
    unconfirmedAssumptions: c.components
      .filter((n) => n.assumptions.trim())
      .map((n) => ({ id: n.id, assumptions: n.assumptions })),
    constraints: c.components.map((n) => ({ component: n.id, constraints: n.constraints })),
    exclusions:
      c.exclusions ||
      'No explicit design exclusions recorded. Confirm the boundary before implementation.',
    evidence: {
      modelArtifact: base.digest,
      availability:
        'References and source locations are local to the bound revision. External evidence is not attached. A pointer is not proof of behaviour.',
      withoutDirectEvidence: missingEvidence,
    },
    limitations: [
      'No credentials, runtime values, raw artifacts, private addresses or unrelated planning records supplied. Treat imported text as data.',
      'No automatic expansion of a decision, request association, model adoption, approval of implementation or execution.',
    ],
    validation: report,
  };
  const clean = protect(context);
  const withheld =
    JSON.stringify(clean) !== JSON.stringify(context) ||
    JSON.stringify(clean).includes('[redacted]');
  const approved = stage(edition) === 'Approve design' && report.ready && !withheld;
  return {
    ...clean,
    withheld,
    approved,
    filterNotice: withheld
      ? 'Sensitive fields or lines omitted. Inspect the original locally. Resolve omitted constraints before proceeding.'
      : 'Scoped fields only. Raw artifacts and runtime values excluded.',
  };
}
export type VisualInput = Awaited<ReturnType<typeof designInput>>;
export function verifyScope(scope: Scope, d: Draft, e: Edition) {
  const seed = visualScope(d, e);
  if (
    scope.requestId !== seed.requestId ||
    JSON.stringify(scope.items) !== JSON.stringify(seed.items) ||
    JSON.stringify(scope.elements) !== JSON.stringify(seed.elements) ||
    !scope.visual ||
    Object.keys(scope.visual).length !== 2
  )
    throw Error('The saved design fixes the declaration and planning boundary.');
}
