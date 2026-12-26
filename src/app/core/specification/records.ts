import { digest } from '../solution-design/context';
import { filterSpecification as safe } from './filter';
import { parseArtifactJson, isObject, nonblank } from '../ai-workspace/artifact-json';
import type { ProjectArtifactReader, ProjectArtifactWriter } from '../project/project-artifacts';
import { prepare, protectedText, type Scope, type Context, type Specification } from './prepare';

export interface Signoff {
  action: 'review' | 'authorize' | 'return';
  actor: string;
  rationale: string;
  timestamp: string;
  sha256: string;
}
export interface Edition {
  id: string;
  version: number;
  content: Specification;
  sha256: string;
  review?: Signoff;
  authorization?: Signoff;
  exports: { purpose: Purpose; sha256: string; timestamp: string; reviewed: boolean }[];
}
export type Purpose = 'draft' | 'authorized';
export type History = readonly Edition[];
export const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
// Format 0.1 binds the edition envelope, not the download or content alone.
export function specificationDigest(id: string, version: number, content: unknown) {
  return digest(json({ id, version, content }));
}
function requireCondition(condition: unknown): asserts condition {
  if (!condition) throw Error('Specification integrity, readiness or review check failed.');
}
function immutable<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}

export async function draft(ctx: Context, scope: Scope, history: History, previous?: Edition) {
  const actual = await prepare(ctx, structuredClone(scope));
  const content = JSON.parse(json(safe(actual))) as Specification;
  requireCondition(json(content.scope) === json(scope));

  if (previous)
    requireCondition(history.includes(previous) && previous.content.projectId === ctx.projectId);
  const id = previous?.id ?? 'SPEC-' + crypto.randomUUID();
  const version = history.filter((e) => e.id === id).length + 1;
  const sha256 = await specificationDigest(id, version, content);
  return immutable({ id, version, content, sha256, exports: [] } as Edition);
}
export function latest(history: History, e: Edition) {
  return history.filter((s) => s.id === e.id).at(-1) === e;
}
export function status(e: Edition, stale: boolean) {
  if (stale) return 'Outdated';
  if (e.authorization) return 'Authorized for implementation';
  if (e.review?.action === 'return') return 'Requires clarification';
  if (!e.content.ready)
    return e.content.findings.some((f) => f.area === 'Technical decision' && f.state === 'Blocking')
      ? 'Requires technical decisions'
      : 'Requires clarification';
  return e.review ? 'Reviewed' : 'Ready for developer review';
}
function verify(e: Edition) {
  const { content, sha256 } = e;
  requireCondition(
    content.ready &&
      content.requirements.length &&
      content.findings.length &&
      content.findings.every((f) => f.state === 'Satisfied' || f.state === 'Advisory'),
  );
  requireCondition(
    e.review?.action === 'review' &&
      e.review.sha256 === sha256 &&
      nonblank(e.review.actor) &&
      nonblank(e.review.rationale),
  );
  if (e.authorization)
    requireCondition(
      e.authorization.action === 'authorize' &&
        e.authorization.sha256 === sha256 &&
        nonblank(e.authorization.actor) &&
        nonblank(e.authorization.rationale),
    );
}
export async function validateCurrent(ctx: Context, history: History, e: Edition) {
  requireCondition(latest(history, e) && (!e.review || e.review.sha256 === e.sha256));
  const actual = await prepare(ctx, e.content.scope);
  requireCondition(
    (await specificationDigest(e.id, e.version, safe(actual))) === e.sha256 &&
      json(safe(actual)) === json(e.content),
  );
}
export async function decide(
  ctx: Context,
  history: History,
  e: Edition,
  action: Signoff['action'],
  actor: string,
  rationale: string,
) {
  await validateCurrent(ctx, history, e);
  requireCondition(
    (action === 'return' || (e.content.ready && (action === 'review' || action === 'authorize'))) &&
      !e.authorization,
  );
  const sign = {
    action,
    actor: protectedText(actor),
    rationale: protectedText(rationale),
    timestamp: new Date().toISOString(),
    sha256: e.sha256,
  };
  requireCondition(sign.actor && sign.rationale);
  if (action === 'authorize') verify(e);
  else requireCondition(!e.review);
  return immutable(action !== 'authorize' ? { ...e, review: sign } : { ...e, authorization: sign });
}
// Reuse the MVP 20 release gate for an agent document. Never create an export event for a preview.
export async function authorizedDocument(ctx: Context, history: History, e: Edition) {
  requireCondition(history.includes(e) && e.content.projectId === ctx.projectId);
  await validateCurrent(ctx, history, e);
  return documentFor(e, 'authorized', false);
}
function documentFor(e: Edition, purpose: Purpose, stale: boolean) {
  requireCondition(purpose === 'draft' || purpose === 'authorized');
  if (purpose === 'authorized') {
    verify(e);
    requireCondition(!stale && e.authorization);
  }
  const clean = safe(e.content) as Specification;
  return {
    type: 'jframework.implementation-specification',
    formatVersion: '0.1',
    purpose,
    notice:
      purpose === 'draft'
        ? 'DRAFT · Clarification and research only. Implementation is prohibited.'
        : 'Authorization is limited to this exact scope. No execution, production approval or global model approval is asserted.',
    status: stale ? 'Outdated' : purpose === 'draft' ? 'Draft' : status(e, false),
    outstanding: clean.findings.filter((f) => f.state !== 'Satisfied'),
    specificationId: e.id,
    version: e.version,
    specificationSha256: e.sha256,
    scopeSha256: clean.binding.scopeSha256,
    reviewState: stale ? 'Outdated' : (e.review?.action ?? 'Unreviewed'),
    specification: clean,
    review: safe(e.review ?? null),
    authorization: purpose === 'authorized' ? safe(e.authorization) : null,
  };
}
export async function exportFile(ctx: Context, history: History, e: Edition, purpose: Purpose) {
  requireCondition(
    history.includes(e) &&
      e.content.projectId === ctx.projectId &&
      (await specificationDigest(e.id, e.version, e.content)) === e.sha256,
  );
  let stale = true;
  try {
    await validateCurrent(ctx, history, e);
    stale = false;
  } catch {
    if (purpose !== 'draft') throw Error('Outdated specification. Regenerate and review.');
  }
  const text = json(documentFor(e, purpose, stale));
  const sha256 = await digest(text);
  return {
    text,
    record: immutable({
      ...e,
      exports: [
        ...e.exports,
        { purpose, sha256, reviewed: !!e.review, timestamp: new Date().toISOString() },
      ],
    }),
  };
}

function exportedEdition(e: Edition, ref: Edition['exports'][number]) {
  requireCondition(typeof ref.reviewed === 'boolean' && (!ref.reviewed || !!e.review));
  return ref.reviewed ? e : { ...e, review: undefined, authorization: undefined };
}
async function validateRecord(e: Edition, projectId: string, version: number) {
  const content = e.content;
  requireCondition(
    isObject(content) &&
      isObject(content.scope) &&
      Array.isArray(content.verification) &&
      isObject(content.acceptanceCriteria) &&
      isObject(content.technology),
  );
  requireCondition(
    /^SPEC-[a-f0-9-]{36}$/.test(e.id) &&
      e.version === version &&
      content.projectId === projectId &&
      Array.isArray(content.requirements) &&
      Array.isArray(content.findings) &&
      Array.isArray(content.verification) &&
      typeof content.ready === 'boolean' &&
      content.ready ===
        content.findings.every((f) => ['Satisfied', 'Advisory'].includes(f.state)) &&
      Array.isArray(e.exports) &&
      (await specificationDigest(e.id, version, content)) === e.sha256,
  );
  const s = content.scope;
  requireCondition(content.binding.scopeSha256 === (await digest(JSON.stringify(s))));
  requireCondition(
    nonblank(content.featureId) &&
      Number.isSafeInteger(content.baseRevision) &&
      content.baseRevision > 0 &&
      /^[0-9a-f]{64}$/.test(content.modelSha256) &&
      /^[0-9a-f]{64}$/.test(content.planningSha256) &&
      Array.isArray(content.declarations) &&
      Array.isArray(content.corrections) &&
      Array.isArray(content.designs) &&
      Array.isArray(s.elements) &&
      Array.isArray(s.items) &&
      (s.items.length || s.elements.length || !!s.visual) &&
      [
        s.assessment,
        s.notes,
        s.exclusions,
        s.criteria,
        s.requestId,
        ...s.elements,
        ...s.items,
      ].every((v) => typeof v === 'string') &&
      Object.keys(s).length === (s.visual ? 8 : 7) &&
      !!s.visual === !!content.visual &&
      content.findings.every(
        (f) =>
          ['Satisfied', 'Advisory', 'Blocking', 'Unknown'].includes(f.state) &&
          nonblank(f.area) &&
          nonblank(f.message) &&
          nonblank(f.source),
      ),
  );
  if (e.review)
    requireCondition(
      protectedText(e.review.actor) === e.review.actor &&
        protectedText(e.review.rationale) === e.review.rationale &&
        Object.keys(e.review).length === 5 &&
        (e.review.action === 'return' || (e.review.action === 'review' && content.ready)) &&
        e.review.sha256 === e.sha256 &&
        nonblank(e.review.actor) &&
        nonblank(e.review.rationale) &&
        Number.isFinite(Date.parse(e.review.timestamp)),
    );
  if (e.authorization) {
    requireCondition(
      protectedText(e.authorization.actor) === e.authorization.actor &&
        protectedText(e.authorization.rationale) === e.authorization.rationale &&
        Object.keys(e.authorization).length === 5,
    );
    verify(e);
    requireCondition(
      Number.isFinite(Date.parse(e.authorization.timestamp)) &&
        e.authorization.timestamp >= e.review!.timestamp,
    );
  }
  for (const ref of e.exports) {
    requireCondition(Object.keys(ref).length === 4 && Number.isFinite(Date.parse(ref.timestamp)));
    const valid =
      (await digest(json(documentFor(exportedEdition(e, ref), ref.purpose, false)))) === ref.sha256;
    requireCondition(
      valid ||
        (ref.purpose === 'draft' &&
          (await digest(json(documentFor(exportedEdition(e, ref), 'draft', true)))) === ref.sha256),
    );
  }
}
export async function persist(history: History, table: ProjectArtifactWriter) {
  const refs = [];
  const put = (text: string) => table.add(new TextEncoder().encode(text));
  for (const e of history) {
    const files = [];
    for (const ref of e.exports) {
      let text = json(documentFor(exportedEdition(e, ref), ref.purpose, false));
      if ((await digest(text)) !== ref.sha256)
        text = json(documentFor(exportedEdition(e, ref), ref.purpose, true));
      requireCondition((await put(text)) === ref.sha256);
      files.push(ref.sha256);
    }
    refs.push({ record: await put(json(e)), files });
  }
  return refs;
}
export async function restore(input: unknown, table: ProjectArtifactReader, projectId: string) {
  requireCondition(Array.isArray(input));
  const history: Edition[] = [];
  for (const row of input) {
    requireCondition(isObject(row) && Array.isArray(row['files']) && Object.keys(row).length === 2);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(table.get(row['record']));
    const e = parseArtifactJson(text, 'specification history') as Edition;
    requireCondition(
      json(e) === text &&
        isObject(e) &&
        Object.keys(e).every((k) =>
          ['id', 'version', 'content', 'sha256', 'review', 'authorization', 'exports'].includes(k),
        ),
    );
    await validateRecord(e, projectId, history.filter((h) => h.id === e.id).length + 1);
    requireCondition(json(e.exports.map((r) => r.sha256)) === json(row['files']));
    for (const ref of e.exports) table.get(ref.sha256);
    history.push(immutable(e));
  }
  return immutable(history);
}
