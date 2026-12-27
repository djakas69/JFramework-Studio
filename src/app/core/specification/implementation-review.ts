import { parseArtifactJson, isObject } from '../ai-workspace/artifact-json';
import { sha256 } from '../sha256';
import { digest } from '../solution-design/context';
import type { ProjectArtifactReader, ProjectArtifactWriter } from '../project/project-artifacts';
import { json } from './records';
import { protect } from './visual-input';
import {
  checkActive,
  implementation,
  type Workspace,
  type Handoff,
  type Handoffs,
} from './handoff';

export const decisions = [
  'Clarification needed',
  'Changes requested',
  'Review accepted',
  'Rejected',
] as const;
export type Decision = (typeof decisions)[number];
const outcomes = ['implemented', 'partial', 'notImplemented', 'deviation'] as const;
const type = 'jframework.implementation-result';

function ensure(
  ok: unknown,
  message = 'Invalid implementation result structure or integrity.',
): asserts ok {
  if (!ok) throw Error(message);
}
function exact(v: unknown, keys: string, optional = ''): asserts v is Record<string, unknown> {
  const expected = keys.split(' '),
    allowed = [...expected, ...optional.split(' ').filter(Boolean)];
  ensure(
    isObject(v) &&
      expected.every((k) => Object.hasOwn(v, k)) &&
      Object.keys(v).every((k) => allowed.includes(k)),
  );
}
// Raw bytes have to survive round trips, so reject sensitive lines instead of rewriting them.
export function safeText(value: unknown): asserts value is string {
  ensure(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= 2048 &&
      !/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(value),
  );
  ensure(
    protect(value) === value &&
      !/(?:\b(?:api[ _-]?key|token|password|pwd|secret|session[ _-]?id|runtime[ _-]?(?:data|value)|private[ _-]?value|connection[ _-]?string|cookie|client[ _-]?secret)\s*(?:[:=]|(?:is|equals)\s)|\b(?:https?|ssh|ftp|file|wss?):|\/(?:home|Users|root|tmp|etc|var|mnt)\/|\b(?:\d{1,3}\.){3}\d{1,3}\b|-----END|\beyJ[\w-]+\.[\w.-]+|[\r\n]\s*-----|\b(?:set-cookie|x-api-key|x-auth-token)\b)/i.test(
        value,
      ) &&
      !/(?:-----BEGIN|\b(?:token|secret|password|credential|cookie|authorization|access[_ -]?key|runtime value|api[_ -]?key)\s+(?:value\s+)?(?:["'][^"']+["']|[\w.-]*\d[\w.-]{5,})|\b(?:Bearer|Basic)\s+\S+|\b(?:data|javascript|file):|<\/?[a-z][^>]*>|\b[A-Za-z0-9+/=_-]{90,})/i.test(
        value,
      ),
    'Withheld: remove private values, markup or raw data and submit a safe report.',
  );
}
function identifier(v: unknown): asserts v is string {
  safeText(v);
  ensure(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v));
}
function instant(value: unknown): asserts value is string {
  ensure(
    typeof value === 'string' &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value,
  );
}
function list(input: unknown): unknown[] {
  ensure(Array.isArray(input) && input.length <= 5000);
  return input;
}
function refs(input: unknown, valid?: Set<string>) {
  const ids = list(input);
  ensure(new Set(ids).size === ids.length);
  return ids.map((id) => {
    identifier(id);
    ensure(!valid || valid.has(id), 'Unknown requirement, scenario, change or evidence reference.');
    return id;
  });
}
function records(input: unknown, keys: string, optional = '') {
  const ids = new Set<string>();
  return list(input).map((v) => {
    exact(v, 'id ' + keys, optional);
    const id = v['id'];
    identifier(id);
    ensure(!ids.has(id), 'Repeated item identifier.');
    ids.add(id);
    return { ...v, id } as Record<string, unknown> & { id: string };
  });
}
function choice<T extends string>(value: unknown, items: readonly T[]): T {
  ensure(items.some((v) => v === value));
  return value as T;
}
export function resultBinding(h: Handoff) {
  const b = h.body.context.binding,
    s = h.body.specification;
  ensure(
    h.body.purpose === implementation &&
      s &&
      h.body.authorization?.action === 'authorize' &&
      h.body.authorization.sha256 === s.sha256 &&
      s.review?.action === 'review' &&
      s.review.sha256 === s.sha256 &&
      h.body.context.approved,
    'Invalid or missing authorization. Clarification requests cannot authorize implementation.',
  );
  return {
    requestId: h.body.requestId,
    requestSha256: h.sha256,
    projectId: b.project,
    featureId: b.feature,
    revision: b.revision,
    modelSha256: b.digest,
    designId: b.designId,
    designVersion: b.version,
    designSha256: b.contentDigest,
    specificationId: s.id,
    specificationVersion: s.version,
    scopeSha256: s.scopeSha256,
    specificationSha256: s.sha256,
  };
}
export function template(h: Handoff) {
  const binding = resultBinding(h),
    s = h.body.specification!;
  return {
    type,
    formatVersion: '0.1',
    resultId: 'IR-' + crypto.randomUUID(),
    created: new Date().toISOString(),
    binding,
    summary: 'Replace with actual reported outcome.',
    status: 'failed',
    coverage: s.requirements.map((r) => ({
      id: r.id,
      status: 'notImplemented',
      detail: 'No implementation reported.',
      evidence: [],
    })),
    changes: [],
    tests: [],
    verification: s.verification.map((v) => ({
      id: v.id,
      status: 'notRun',
      actual: 'No execution reported.',
      evidence: [],
    })),
    evidence: [],
    deviations: [],
    assumptions: [],
    questions: [],
    decisions: [],
  };
}

function parse(bytes: Uint8Array<ArrayBuffer>, h: Handoff) {
  ensure(bytes.length > 0 && bytes.length <= 2_000_000, 'Expected a result of at most 2 MB.');
  let data: unknown;
  try {
    data = parseArtifactJson(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      'implementation result',
    );
  } catch {
    throw Error('Use UTF-8 JSON with unique properties. Input details withheld.');
  }

  exact(
    data,
    'type formatVersion resultId created binding summary status coverage changes tests verification evidence deviations assumptions questions decisions',
    'agent',
  );
  ensure(
    data['type'] === type && data['formatVersion'] === '0.1',
    'Unsupported implementation result type or version.',
  );
  const resultId = data['resultId'],
    created = data['created'],
    summary = data['summary'];
  identifier(resultId);
  instant(created);
  safeText(summary);
  const binding = resultBinding(h),
    raw = data['binding'];
  exact(raw, Object.keys(binding).join(' '));
  for (const [k, v] of Object.entries(binding))
    ensure(raw[k] === v, 'Incorrect handoff, model, design or specification binding.');
  const agent = data['agent'];
  if (agent !== undefined) {
    exact(agent, 'name', 'provider');
    safeText(agent['name']);
    if ('provider' in agent) safeText(agent['provider']);
  }
  const spec = h.body.specification!,
    req = new Set(spec.requirements.map((r) => r.id)),
    cases = new Set(spec.verification.map((v) => v.id));
  const evidence = records(data['evidence'], 'reference').map((x) => {
    const reference = x['reference'];
    safeText(reference);
    return { id: x.id, reference };
  });
  const pointers = new Set(evidence.map((e) => e.id));
  const coverage = records(data['coverage'], 'status detail evidence').map((x) => {
    const detail = x['detail'];
    safeText(detail);
    ensure(req.has(x.id), 'Unknown requirement.');
    return {
      id: x.id,
      status: choice(x['status'], outcomes),
      detail,
      evidence: refs(x['evidence'], pointers),
    };
  });
  const changes = records(
    data['changes'],
    'action file components requirements description evidence',
    'repository commit',
  ).map((x) => {
    const file = x['file'],
      description = x['description'];
    safeText(file);
    safeText(description);
    ensure(
      !/^(?:[\\/]|\w:)|\\|(?:^|\/)\.\.(?:\/|$)|[?#]/.test(file),
      'Use repository-relative change paths.',
    );
    const repository = x['repository'],
      commit = x['commit'];
    if (repository !== undefined) identifier(repository);
    if (commit !== undefined) ensure(typeof commit === 'string' && /^[\da-f]{7,64}$/i.test(commit));
    return {
      id: x.id,
      file,
      description,
      repository,
      commit,
      action: choice(x['action'], ['added', 'modified', 'deleted'] as const),
      components: refs(x['components']),
      requirements: refs(x['requirements'], req),
      evidence: refs(x['evidence'], pointers),
    };
  });
  const verification = records(data['verification'], 'status actual evidence').map((x) => {
    ensure(cases.has(x.id), 'Unknown verification scenario.');
    const actual = x['actual'];
    safeText(actual);
    return {
      id: x.id,
      actual,
      status: choice(x['status'], ['passed', 'failed', 'blocked', 'notRun'] as const),
      evidence: refs(x['evidence'], pointers),
    };
  });
  const tests = records(data['tests'], 'action description scenarios requirements evidence').map(
    (x) => {
      const description = x['description'];
      safeText(description);
      return {
        id: x.id,
        description,
        action: choice(x['action'], ['added', 'modified'] as const),
        scenarios: refs(x['scenarios'], cases),
        requirements: refs(x['requirements'], req),
        evidence: refs(x['evidence'], pointers),
      };
    },
  );
  const deviations = records(data['deviations'], 'description requirements changes').map((x) => {
    const description = x['description'];
    safeText(description);
    return {
      id: x.id,
      description,
      requirements: refs(x['requirements'], req),
      changes: refs(x['changes'], new Set(changes.map((c) => c.id))),
    };
  });
  const notes = (k: string) =>
    list(data[k]).map((t) => {
      safeText(t);
      return t;
    });
  return {
    resultId,
    created,
    summary,
    binding,
    agent: agent as { name: string; provider?: string } | undefined,
    status: choice(data['status'], ['successful', 'partial', 'failed'] as const),
    coverage,
    changes,
    tests,
    verification,
    evidence,
    deviations,
    assumptions: notes('assumptions'),
    questions: notes('questions'),
    decisions: notes('decisions'),
  };
}

export type Report = ReturnType<typeof parse>;
export interface Assessment {
  requirement: string;
  decision: Decision;
  finding: string;
}
export interface Review {
  developer: string;
  timestamp: string;
  decision: Decision;
  rationale: string;
  findings: string[];
  items: Assessment[];
  resultSha256: string;
  requestSha256: string;
  specificationSha256: string;
}
export interface Attempt {
  request: Handoff;
  report: Report;
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  reviews: readonly Review[];
}
export type Attempts = readonly Attempt[];

export async function importResult(
  history: Attempts,
  request: Handoff,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Attempts> {
  ensure(bytes.length <= 2_000_000, 'Report exceeds the import limit.');
  const original = new Uint8Array(bytes);
  ensure(
    (await digest(json(request.body))) === request.sha256,
    'Original handoff digest mismatch.',
  );
  const report = parse(original, request);
  ensure(
    !history.some((a) => a.report.resultId === report.resultId),
    'Result ID already imported. A subsequent attempt needs a new ID.',
  );
  return [
    ...history,
    { request, report, bytes: original, sha256: await sha256(original), reviews: [] },
  ];
}

export async function authority(ctx: Workspace, h: Handoff) {
  try {
    resultBinding(h);
  } catch {
    return 'Invalid or missing authorization';
  }
  try {
    await checkActive(ctx, h);
    return 'Current authorized request';
  } catch {
    return 'Stale or superseded request';
  }
}
export function superseded(rows: Attempts, a: Attempt) {
  return rows.slice(rows.indexOf(a) + 1).some((x) => x.request.sha256 === a.request.sha256);
}

export function compare(h: Handoff, r: Report) {
  const s = h.body.specification!;
  const requirements = s.requirements.map((q) => ({
    ...q,
    coverage: r.coverage.find((x) => x.id === q.id),
    files: r.changes.filter((x) => x.requirements.includes(q.id)),
    tests: r.tests.filter((x) => x.requirements.includes(q.id)),
    deviations: r.deviations.filter((x) => x.requirements.includes(q.id)),
    scenarios: s.verification.filter(
      (x) => x.requirements.includes(q.id) || q.verification.includes(x.id),
    ),
  }));
  const scenarios = s.verification.map((v) => ({
    ...v,
    execution: r.verification.find((x) => x.id === v.id),
    tests: r.tests.filter((x) => x.scenarios.includes(v.id)),
  }));
  const shared: string[] = [],
    advisories: string[] = [];
  if (r.status !== 'successful') shared.push('Reported outcome: ' + r.status);
  const known = new Set([
    ...h.body.context.proposal.content.components.map((c) => c.id),
    ...s.declarations.filter((d) => /component/i.test(d.category)).map((d) => d.id),
  ]);
  const scope: string[] = [];
  for (const f of r.changes) {
    if (!f.requirements.length) scope.push(f.id + ' · Possible scope violation: unmapped change');
    if (!f.components.length) scope.push(f.id + ' · No component mapping');
    for (const id of f.components)
      if (!known.has(id)) scope.push(f.id + ' · Outside declared components: ' + id);
  }
  for (const d of r.deviations) scope.push(d.id + ' · Declared deviation: ' + d.description);
  shared.push(...scope);
  const blockers = [...shared];
  const scenarioGaps = new Map<string, string[]>();
  for (const v of scenarios) {
    const reasons: string[] = [];
    const missing = [];
    if (v.execution?.status !== 'passed')
      missing.push('requires a reported pass (' + (v.execution?.status ?? 'missing') + ')');
    if (!v.execution?.evidence.length) missing.push('missing scenario evidence');
    if (!v.tests.length) missing.push('missing test mapping');
    if (missing.length) reasons.push(v.id + ' · ' + missing.join(', '));
    scenarioGaps.set(v.id, reasons);
    blockers.push(...reasons);
  }
  const itemGaps = new Map<string, string[]>();
  for (const q of requirements) {
    const reasons: string[] = [];
    if (!q.coverage) reasons.push(q.id + ' · Missing coverage');
    else if (q.coverage.status !== 'implemented')
      reasons.push(q.id + ' · ' + q.coverage.status + ' · Full implementation required.');
    if (!q.coverage?.evidence.length) reasons.push(q.id + ' · Missing direct evidence');
    if (!q.files.length) reasons.push(q.id + ' · No mapped file');
    const tests = r.tests.filter(
      (t) => t.requirements.includes(q.id) || q.scenarios.some((v) => t.scenarios.includes(v.id)),
    );
    if (!tests.length && !q.scenarios.length)
      reasons.push(q.id + ' · Map a reported test directly or through a required scenario.');
    blockers.push(...reasons);
    itemGaps.set(q.id, [...reasons, ...q.scenarios.flatMap((v) => scenarioGaps.get(v.id) ?? [])]);
  }
  for (const file of r.changes) {
    if (!file.evidence.length) {
      const reason = file.id + ' · Missing file evidence';
      blockers.push(reason);
      for (const id of file.requirements) itemGaps.get(id)?.push(reason);
    }
  }
  for (const t of r.tests) {
    if (!t.scenarios.length && !t.requirements.length) {
      advisories.push(t.id + ' · Unmapped test');
      continue;
    }
    if (!t.evidence.length) {
      const reason = t.id + ' · Missing test evidence';
      blockers.push(reason);
      for (const q of requirements)
        if (t.requirements.includes(q.id) || q.scenarios.some((v) => t.scenarios.includes(v.id)))
          itemGaps.get(q.id)?.push(reason);
    }
  }
  if (!r.tests.length) blockers.push('No added or modified tests reported.');
  for (const q of r.questions) advisories.push('Open question: ' + q);
  for (const d of r.decisions) advisories.push('Developer decision: ' + d);
  const usedEvidence = new Set(
    [...r.coverage, ...r.changes, ...r.tests, ...r.verification].flatMap(
      (record) => record.evidence,
    ),
  );
  for (const entry of r.evidence)
    if (!usedEvidence.has(entry.id)) advisories.push(entry.id + ' · Unmapped evidence');
  return {
    requirements,
    scenarios,
    risks: [...blockers, ...advisories],
    blockers,
    advisories,
    itemGaps,
    shared,
  };
}

type ReviewDraft = Pick<Review, 'decision' | 'findings' | 'items'>;

// Apply to new decisions and current labels only. Stored events retain their original meaning.
export function eligibility(
  matrix: ReturnType<typeof compare>,
  current: boolean,
  draft: ReviewDraft,
) {
  const shared = [...matrix.shared];
  const blockers = [...matrix.blockers];
  if (!current) {
    const reason =
      'Use the latest attempt and the current authorized design, revision and specification.';
    shared.unshift(reason);
    blockers.unshift(reason);
  }
  if (draft.findings.some((f) => f.trim()))
    blockers.push('Resolve outstanding developer findings.');
  const items = matrix.requirements.map((q, i) => {
    const item = draft.items[i],
      reasons = [...shared, ...(matrix.itemGaps.get(q.id) ?? [])];
    if (item?.finding.trim()) {
      reasons.push('Resolve the open item finding.');
      blockers.push(q.id + ' · Resolve the open item finding.');
    }
    if (item?.requirement !== q.id || item.decision !== 'Review accepted')
      blockers.push(q.id + ' · Accept the requirement assessment.');
    return reasons;
  });
  const invalidItem = draft.items.some(
    (x, i) => x.decision === 'Review accepted' && items[i]?.length,
  );
  return {
    items,
    blockers,
    invalid: invalidItem || (draft.decision === 'Review accepted' && blockers.length > 0),
  };
}

function validateReview(entry: unknown, a: Attempt): asserts entry is Review {
  exact(
    entry,
    'developer timestamp decision rationale findings items resultSha256 requestSha256 specificationSha256',
  );
  const e = entry as unknown as Review;
  safeText(e.developer);
  instant(e.timestamp);
  safeText(e.rationale);
  choice(e.decision, decisions);
  list(e.findings).forEach(safeText);
  ensure(
    e.resultSha256 === a.sha256 &&
      e.requestSha256 === a.request.sha256 &&
      e.specificationSha256 === a.report.binding.specificationSha256,
  );
  const ids = a.request.body.specification!.requirements.map((x) => x.id);
  ensure(list(e.items).length === ids.length, 'Assess every requirement in the authorized scope.');
  e.items.forEach((v, i) => {
    exact(v, 'requirement decision finding');
    ensure(v.requirement === ids[i]);
    choice(v.decision, decisions);
    if (v.finding !== '') safeText(v.finding);
    if (e.decision === 'Review accepted')
      ensure(v.decision === e.decision, 'Resolve every item assessment before review acceptance.');
  });
}
export async function assess(
  ctx: Workspace,
  history: Attempts,
  a: Attempt,
  review: Pick<Review, 'developer' | 'decision' | 'rationale' | 'findings' | 'items'>,
) {
  ensure(
    history.includes(a) &&
      (await sha256(a.bytes)) === a.sha256 &&
      json(parse(a.bytes, a.request)) === json(a.report),
    'Changed report or selection.',
  );
  const e = {
    ...structuredClone(review),
    timestamp: new Date().toISOString(),
    resultSha256: a.sha256,
    requestSha256: a.request.sha256,
    specificationSha256: a.report.binding.specificationSha256,
  };
  validateReview(e, a);
  if (
    e.decision === 'Review accepted' ||
    e.items.some((item) => item.decision === 'Review accepted')
  ) {
    ensure(!superseded(history, a), 'Historical attempt. Review the latest submission.');
    await checkActive(ctx, a.request);
    const guard = eligibility(compare(a.request, a.report), true, e);
    ensure(!guard.invalid, guard.blockers.join(' · ') || 'Requirement acceptance blocked.');
  }
  return history.map((row) => (row === a ? { ...row, reviews: [...row.reviews, e] } : row));
}

export async function saveAttempts(rows: Attempts, table: ProjectArtifactWriter) {
  const records = [];
  for (const a of rows) {
    ensure((await table.add(a.bytes)) === a.sha256);
    ensure(json(parse(a.bytes, a.request)) === json(a.report));
    for (const entry of a.reviews) validateReview(entry, a);
    records.push({ resultSha256: a.sha256, requestSha256: a.request.sha256, reviews: a.reviews });
  }
  return { version: '0.1', records, historySha256: await digest(json(records)) };
}
export async function restoreAttempts(
  data: unknown,
  table: ProjectArtifactReader,
  requests: Handoffs,
) {
  exact(data, 'version records historySha256');
  const records = list(data['records']);
  ensure(
    data['version'] === '0.1' &&
      records.length &&
      (await digest(json(records))) === data['historySha256'],
    'Invalid implementation history checksum.',
  );
  const rows: Attempt[] = [];
  for (const link of records) {
    exact(link, 'resultSha256 requestSha256 reviews');
    const h = requests.find((x) => x.sha256 === link['requestSha256']);
    ensure(h, 'Missing original implementation handoff.');
    const bytes = table.get(link['resultSha256']);
    const a = (await importResult(rows, h, bytes)).at(-1)!;
    ensure(a.sha256 === link['resultSha256']);
    const reviews = list(link['reviews']).map((event) => {
      validateReview(event, a);
      return event;
    });
    rows.push({ ...a, reviews });
  }
  return rows;
}
