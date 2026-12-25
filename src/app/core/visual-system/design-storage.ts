import type { ModelSessionSnapshot } from '../model/model-revision';
import { buildSemanticIndex } from '../model/semantic-index';
import { featureOf, type Planning } from '../planning/change-plan';
import { sha256 } from '../sha256';
import type { ProjectArtifactReader, ProjectArtifactWriter } from '../project/project-artifacts';
import { projectSystem } from './projection';
import {
  actions,
  designDigest,
  matchesBase,
  validateContent,
  type Base,
  type Draft,
  type Portfolio,
} from './design';

const encode = (value: string) => new TextEncoder().encode(value);
export async function designBase(project: string, session: ModelSessionSnapshot): Promise<Base> {
  const row = session.history.find((r) => r.id === session.active);
  const feature = featureOf(row?.model ?? null)?.id;
  if (!row || !feature) throw Error('Open a named feature in a working project first.');
  return { project, feature, revision: row.id, digest: await sha256(encode(row.model.text)) };
}
function requireValue(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid visual design history, reference or revision binding.');
}
function checkFields(value: object, keys: string, extra: string[] = []) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value));
  const strings = keys.split(' ').filter(Boolean);
  requireValue(Object.keys(value).length === strings.length + extra.length);
  for (const key of strings)
    requireValue(typeof Reflect.get(value, key) === 'string' && Object.hasOwn(value, key));
  for (const key of extra) requireValue(Object.hasOwn(value, key));
}
export async function savePortfolio(rows: Portfolio, table: ProjectArtifactWriter) {
  return { version: '0.1', sha256: await table.add(encode(JSON.stringify(rows))) };
}

export async function readPortfolio(
  raw: unknown,
  table: ProjectArtifactReader,
  project: string,
  session: ModelSessionSnapshot,
  planning?: Planning,
): Promise<Portfolio> {
  const manifest = raw as { version: string; sha256: string };
  checkFields(manifest, 'version sha256');
  requireValue(manifest.version === '0.1');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(table.get(manifest.sha256));
  const drafts = JSON.parse(source) as Draft[];
  requireValue(Array.isArray(drafts) && drafts.length && JSON.stringify(drafts) === source);
  const identities = new Set<string>();
  const cache = new Map<number, ReturnType<typeof projectSystem>>();
  for (const d of drafts) {
    checkFields(d, 'project feature digest id', ['revision', 'versions']);
    requireValue(
      /^VD-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(d.id) && !identities.has(d.id),
    );
    identities.add(d.id);
    const r = session.history.find((row) => row.id === d.revision);
    requireValue(r && matchesBase(d, await designBase(project, { ...session, active: r.id })));
    let p = cache.get(r.id);
    if (!p) {
      p = projectSystem(r.model, buildSemanticIndex(r.model));
      cache.set(r.id, p);
    }
    requireValue(Array.isArray(d.versions) && d.versions.length);
    const known = new Set<string>();
    let retained = new Set<string>();
    for (const [i, v] of d.versions.entries()) {
      checkFields(v, '', ['version', 'content', 'reviews']);
      requireValue(v.version === i + 1 && Array.isArray(v.reviews));
      const c = v.content;
      checkFields(c, 'objective request plan item exclusions questions decisions verification', [
        'components',
        'relationships',
      ]);
      requireValue(Array.isArray(c.components) && Array.isArray(c.relationships));
      for (const n of c.components) {
        checkFields(
          n,
          'id name kind purpose inputs outputs constraints assumptions questions rationale',
          ['references'],
        );
        requireValue(
          Array.isArray(n.references) && n.references.every((id) => typeof id === 'string'),
        );
      }
      for (const e of c.relationships)
        checkFields(e, 'id from to kind meaning rationale constraints questions');
      const next = new Set<string>();
      for (const row of [...c.components, ...c.relationships]) {
        const key = (Object.hasOwn(row, 'from') ? 'edge:' : 'node:') + row.id;
        requireValue(!known.has(row.id) || retained.has(key));
        known.add(row.id);
        next.add(key);
      }
      retained = next;
      const report = validateContent(c, p, planning);
      requireValue(!report.errors.length);
      let reviewed = false;
      for (const [j, event] of v.reviews.entries()) {
        checkFields(event, 'action developer timestamp rationale digest contentDigest', [
          'version',
        ]);
        requireValue(event.contentDigest === (await designDigest(d, v)));
        requireValue(
          event.version === v.version &&
            event.digest === d.digest &&
            event.developer.trim() &&
            event.rationale.trim() &&
            actions.includes(event.action) &&
            new Date(event.timestamp).toISOString() === event.timestamp,
        );
        requireValue(j === 0 || (j === 1 && reviewed));
        if (event.action === 'Approve design') requireValue(reviewed && report.ready);
        if (event.action === 'Review design') requireValue(j === 0);
        reviewed = event.action === 'Review design';
      }
    }
  }
  return drafts;
}
