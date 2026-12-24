import { readJsonArtifact, nonblank, isObject } from '../ai-workspace/artifact-json';
import type { ProjectArtifactReader, ProjectArtifactWriter } from '../project/project-artifacts';
import type { Planning } from '../planning/change-plan';
import type { ModelSessionSnapshot } from '../model/model-revision';
import { digest } from './context';
import {
  origin,
  exact,
  fail,
  validateResponse,
  checkHistory,
  contract,
  same,
  type Design,
} from './design';

export async function encodeDesigns(records: readonly Design[], table: ProjectArtifactWriter) {
  async function link(file: Design['request']) {
    const sha256 = await table.add(new Uint8Array(await file.blob.arrayBuffer()));
    if (sha256 !== file.sha256) fail();
    return { filename: file.filename, sha256 };
  }
  return Promise.all(
    records.map(async (d) => ({
      ...d,
      request: await link(d.request),
      responses: await Promise.all(d.responses.map(link)),
    })),
  );
}
export async function decodeDesigns(
  input: unknown,
  table: ProjectArtifactReader,
  planning: Planning | undefined,
  session: ModelSessionSnapshot,
) {
  if (!planning || !Array.isArray(input)) throw Error('Missing design records or planning scope.');
  const ids = new Set<string>();
  const records: Design[] = [];
  async function read(ref: Record<string, unknown>) {
    if (!exact(ref, ['filename', 'sha256']) || !nonblank(ref['filename']))
      throw Error('Invalid design artifact.');
    return readJsonArtifact(
      new Blob([table.get(ref['sha256'])], { type: 'application/json' }),
      ref['filename'],
      'solution design',
    );
  }
  for (const raw of input) {
    if (
      !exact(raw, ['request', 'responses', 'manual', 'reviews', 'incorporated']) ||
      !['responses', 'reviews', 'manual', 'incorporated'].every((k) => Array.isArray(raw[k]))
    )
      fail();
    let design: Design = {
      request: await read(raw.request),
      responses: [],
      manual: raw.manual,
      reviews: [],
      incorporated: [],
    };
    const data = design.request.data;

    checkHistory(design, planning, planning.projectId);
    const o = origin(design);
    if (
      !exact(o, [
        'requestId',
        'designId',
        'projectId',
        'featureId',
        'businessRequestId',
        'planId',
        'itemId',
        'revision',
        'modelSha256',
        'planningSha256',
      ]) ||
      !Number.isSafeInteger(o.revision) ||
      o.revision < 1 ||
      data['type'] !== 'jframework.solution-design-request' ||
      data['version'] !== '0.1' ||
      !same(data['expectedResponse'], contract) ||
      !data['semanticContext'] ||
      !data['proposedChanges']
    )
      fail();
    const scope = data['proposedChanges'];
    if (!isObject(scope) || !isObject(scope['changePlan']))
      throw Error('Missing originating change plan.');
    const plan = scope['changePlan'];
    if (
      !isObject(scope['businessRequest']) ||
      !isObject(scope['item']) ||
      !Array.isArray(scope['dependencies']) ||
      scope['changePlan']['id'] !== o.planId ||
      scope['changePlan']['feature'] !== o.featureId ||
      scope['changePlan']['revision'] !== o.revision ||
      scope['businessRequest']['id'] !== o.businessRequestId ||
      scope['item']['id'] !== o.itemId
    )
      fail();
    const revision = session.history[o.revision - 1];
    if (
      revision &&
      revision.timestamp === plan['revisionTime'] &&
      (await digest(revision.model.text)) !== o.modelSha256
    )
      fail();
    for (const id of [o.requestId, o.designId]) {
      if (ids.has(id)) fail();
      ids.add(id);
    }
    for (const ref of raw.responses) design = validateResponse(design, await read(ref));
    design = { ...design, reviews: raw.reviews, incorporated: raw.incorporated };
    checkHistory(design, planning, planning.projectId);
    records.push(design);
  }
  return records;
}
