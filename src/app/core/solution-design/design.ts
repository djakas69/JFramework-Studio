import {
  isObject,
  nonblank,
  readJsonArtifact,
  checksum,
  type JsonArtifact,
} from '../ai-workspace/artifact-json';
import type { BusinessRequest, PlanItem, Planning } from '../planning/change-plan';
import type { LoadedModel } from '../model/json-model';
import type { SemanticIndex } from '../model/semantic-index';
import { digest, planningScope, safe, semanticContext } from './context';

export const responseType = 'jframework.solution-design-response';
export const fields = [
  'benefits',
  'drawbacks',
  'architectureChanges',
  'components',
  'dependencies',
  'constraints',
  'risks',
  'assumptions',
  'questions',
  'evidenceNeeds',
  'verification',
  'requiredDecisions',
  'limitations',
] as const;
export type Alternative = { id: string; approach: string; modelReferences: string[] } & Record<
  (typeof fields)[number],
  string[]
>;
export interface ResponseData {
  responseId: string;
  interpretation: string;
  conclusion: string;
  alternatives: Alternative[];
  findings: { claim: string; sources: string[]; date: string | null; limitations: string }[];
  suggestedDecision: string;
  rationale: string;
  synthetic: boolean;
}
export interface Origin {
  projectId: string;
  featureId: string;
  businessRequestId: string;
  planId: string;
  itemId: string;
  requestId: string;
  designId: string;
  revision: number;
  modelSha256: string;
  planningSha256: string;
}
export interface Review {
  id: string;
  source: string;
  alternative: string;
  decision: (typeof decisions)[number];
  rationale: string;
}
export const decisions = ['Prefer', 'Reject', 'Request clarification', 'Request research'] as const;
export interface Design {
  request: JsonArtifact;
  responses: readonly JsonArtifact[];
  manual: Alternative[];
  reviews: Review[];
  incorporated: string[];
}
export const origin = (d: Design) => d.request.data['origin'] as Origin;
export const response = (a: JsonArtifact) => a.data as unknown as ResponseData;
export const fail = () => {
  throw Error('Invalid solution design contract, identifiers or integrity reference.');
};
export function exact(value: unknown, keys: readonly string[]): boolean {
  return (
    isObject(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => same(v, b[i]));
  return (
    isObject(a) &&
    isObject(b) &&
    exact(a, Object.keys(b)) &&
    Object.keys(a).every((k) => same(a[k], b[k]))
  );
}
export const list = (a: unknown) => Array.isArray(a) && a.every(nonblank);
const unique = (ids: string[]) => new Set(ids).size === ids.length;
export function validateOption(option: Alternative) {
  if (
    !exact(option, ['id', 'approach', 'modelReferences', ...fields]) ||
    !nonblank(option.id) ||
    option.id.trim() !== option.id ||
    !nonblank(option.approach) ||
    !fields.every((k) => list(option[k])) ||
    !list(option.modelReferences) ||
    !unique(option.modelReferences)
  )
    fail();
}
export const contract = {
  type: responseType,
  version: '0.1',
  responseId: 'unique string excluding manual',
  origin: 'Copy the entire origin object unchanged',
  requestSha256: 'SHA-256 of exact downloaded request bytes',
  synthetic: false,
  interpretation: 'Explain the problem',
  conclusion: 'alternatives | clarification | research',
  alternatives: [
    {
      id: 'unique string',
      approach: 'Describe proposal',
      modelReferences: ['declared element ID'],
      ...Object.fromEntries(fields.map((k) => [k, []])),
    },
  ],
  findings: [
    { claim: 'Unverified statement', sources: [], date: null, limitations: 'State limitations' },
  ],
  suggestedDecision: '',
  rationale: '',
};
export async function prepare(
  projectId: string,
  business: BusinessRequest,
  item: PlanItem,
  model: LoadedModel,
  index: SemanticIndex,
  supplement: string,
): Promise<Design> {
  const scope = planningScope(business, item);
  const binding: Origin = {
    projectId,
    featureId: scope.changePlan.feature,
    businessRequestId: business.id,
    planId: scope.changePlan.id,
    itemId: item.id,
    requestId: crypto.randomUUID(),
    designId: crypto.randomUUID(),
    revision: scope.changePlan.revision,
    modelSha256: await digest(model.text),
    planningSha256: await digest(JSON.stringify(scope)),
  };
  const data = {
    type: 'jframework.solution-design-request',
    version: '0.1',
    origin: binding,
    instruction:
      'Compare advisory options. Respect declared scopes. Identify assumptions and unknowns. Do not claim execution or invent evidence.',
    proposedChanges: safe(scope),
    businessObjective: safe(scope.changePlan.objective || business.description),
    technicalQuestion: safe(item.question || business.question),
    requiredDecision: safe(item.decision || business.decision),
    constraints: safe([business.constraints, item.constraints].filter(Boolean)),
    supplement: safe(supplement),
    semanticContext: semanticContext(model, index, scope),
    expectedResponse: contract,
  };
  const request = await readJsonArtifact(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
    binding.requestId + '.request.json',
    'solution request',
  );
  return { request, responses: [], manual: [], reviews: [], incorporated: [] };
}
export function validateResponse(design: Design, artifact: JsonArtifact) {
  const raw = artifact.data,
    r = response(artifact);
  if (
    !exact(raw, Object.keys(contract)) ||
    raw['type'] !== responseType ||
    raw['version'] !== '0.1' ||
    !same(raw['origin'], origin(design)) ||
    raw['requestSha256'] !== design.request.sha256 ||
    !nonblank(r.responseId) ||
    r.responseId.trim() !== r.responseId ||
    r.responseId === 'manual' ||
    design.responses.some((a) => response(a).responseId === r.responseId) ||
    typeof r.synthetic !== 'boolean' ||
    !nonblank(r.interpretation) ||
    !['alternatives', 'clarification', 'research'].includes(r.conclusion) ||
    !Array.isArray(r.alternatives) ||
    (!r.alternatives.length && r.conclusion === 'alternatives') ||
    !Array.isArray(r.findings) ||
    typeof r.suggestedDecision !== 'string' ||
    typeof r.rationale !== 'string' ||
    (r.suggestedDecision && !nonblank(r.rationale))
  )
    fail();
  r.alternatives.forEach(validateOption);
  if (!unique(r.alternatives.map((a) => a.id))) fail();
  for (const f of r.findings) {
    if (
      !exact(f, ['claim', 'sources', 'date', 'limitations']) ||
      !nonblank(f.claim) ||
      !list(f.sources) ||
      !nonblank(f.limitations) ||
      !(
        f.date === null ||
        (typeof f.date === 'string' &&
          /^\d{4}-\d\d-\d\d$/.test(f.date) &&
          Number.isFinite(Date.parse(f.date)) &&
          new Date(f.date).toISOString().startsWith(f.date))
      )
    )
      fail();
  }
  return { ...design, responses: [...design.responses, artifact] };
}
export function choices(d: Design) {
  return [
    ...d.responses.flatMap((a) =>
      response(a).alternatives.map((option) => ({ source: response(a).responseId, option })),
    ),
    ...d.manual.map((option) => ({ source: 'manual', option })),
  ].map((row) => ({
    ...row,
    review: [...d.reviews]
      .reverse()
      .find((r) => r.source === row.source && r.alternative === row.option.id),
  }));
}
export function preferred(d: Design) {
  return [...d.reviews].reverse().find((r) => r.decision === 'Prefer');
}
export function canLink(d: Design, r: Review) {
  return (
    preferred(d) === r && choices(d).some((c) => c.review === r) && !d.incorporated.includes(r.id)
  );
}
export function linked(records: readonly Design[], itemId: string) {
  return records
    .filter((d) => origin(d).itemId === itemId)
    .flatMap((d) =>
      d.incorporated.map((id) => {
        const review = d.reviews.find((r) => r.id === id)!;
        const selected = choices(d).find(
          (c) => c.source === review.source && c.option.id === review.alternative,
        )!;
        return { design: d, review, option: selected.option };
      }),
    );
}
export function checkHistory(d: Design, planning: Planning, projectId: string) {
  const o = origin(d);
  const plan = planning.requests.find((r) => r.id === o?.businessRequestId)?.plan;
  if (
    !plan ||
    plan.id !== o.planId ||
    !plan.items.some((i) => i.id === o.itemId) ||
    o.featureId !== plan.feature ||
    o.projectId !== projectId ||
    !nonblank(o.requestId) ||
    !nonblank(o.designId) ||
    !nonblank(o.featureId) ||
    !checksum(o.modelSha256) ||
    !checksum(o.planningSha256)
  )
    fail();
  d.manual.forEach(validateOption);
  if (
    !unique(d.manual.map((m) => m.id)) ||
    !unique(d.reviews.map((r) => r.id)) ||
    !unique(d.incorporated)
  )
    fail();
  for (const r of d.reviews) {
    if (
      !exact(r, ['id', 'source', 'alternative', 'decision', 'rationale']) ||
      !nonblank(r.id) ||
      !nonblank(r.rationale) ||
      !decisions.includes(r.decision) ||
      !choices(d).some((c) => c.source === r.source && c.option.id === r.alternative)
    )
      fail();
  }
  let previous = -1;
  for (const id of d.incorporated) {
    const position = d.reviews.findIndex((r) => r.id === id);
    if (position <= previous || d.reviews[position]?.decision !== 'Prefer') fail();
    previous = position;
  }
}
