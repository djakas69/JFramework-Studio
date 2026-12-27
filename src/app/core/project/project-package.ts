import {
  type Attempts,
  saveAttempts,
  restoreAttempts,
} from '../specification/implementation-review';
import { type Feedback, readFeedback, saveFeedback } from '../specification/feedback';
import { version } from '../../../../package.json';
import { importAdoptionReview } from '../ai-workspace/adoption/adoption-input';
import {
  isObject,
  nonblank,
  readJsonArtifact,
  type JsonArtifact,
  type JsonObject,
} from '../ai-workspace/artifact-json';
import { sameJson } from '../ai-workspace/reconciliation/intent-decision-history';
import {
  adoptionIdentity,
  replacementBlocker,
  type ModelAdoptionRecord,
} from '../model/model-adoption';
import { inspectModel } from '../model/model-import';
import type {
  ModelSessionSnapshot,
  RevisionChange,
  RevisionSnapshot,
} from '../model/model-revision';
import { ProjectArtifactReader, ProjectArtifactWriter } from './project-artifacts';

import { validatePlanning, type Planning } from '../planning/change-plan';

import {
  restoreRequests,
  saveRequests,
  verifyDesignSpecifications,
  type Handoffs,
} from '../specification/handoff';
import { persist, restore, type History } from '../specification/records';
import { readPortfolio, savePortfolio } from '../visual-system/design-storage';
import type { Portfolio } from '../visual-system/design';
import { encodeDesigns, decodeDesigns } from '../solution-design/storage';
const packageType = 'jframework-project';
export const projectFormatVersion = '0.1';
const encoder = new TextEncoder();
const modelDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export interface ProjectMetadata {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly createdAt: string;
}

export interface ProjectSnapshot {
  readonly implementationFeedback?: readonly Feedback[];
  readonly attempts?: Attempts;
  readonly handoffs?: Handoffs;
  readonly visualDesigns?: Portfolio;
  readonly specifications?: History;
  readonly planning?: Planning;
  readonly designs?: readonly import('../solution-design/design').Design[];
  readonly project: ProjectMetadata;
  readonly snapshot: { readonly timestamp: string; readonly studioVersion: string };
  readonly model: ModelSessionSnapshot;
  readonly artifactCount: number;
}

export interface ProjectDownload {
  readonly filename: string;
  readonly blob: Blob;
  readonly snapshot: ProjectSnapshot;
}

function fields(value: unknown, ...keys: string[]): value is JsonObject {
  return (
    isObject(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function timestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && time.toISOString() === value;
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function artifactLink(artifact: JsonArtifact) {
  return { filename: artifact.filename, sha256: artifact.sha256 };
}

function adoptionData(record: ModelAdoptionRecord) {
  return {
    id: record.id,
    preparedEpoch: record.preparedEpoch,
    feature: record.feature,
    safeFeature: record.safeFeature,
    reviewPackageId: record.reviewPackageId,
    review: artifactLink(record.review),
    originalRequest: artifactLink(record.originalRequest),
    originalResponse: artifactLink(record.originalResponse),
    previous: record.previous,
    resulting: record.resulting,
    authorization: record.authorization,
    validationFindings: record.validationFindings,
    timestamp: record.timestamp,
  };
}

async function readOriginal(table: ProjectArtifactReader, link: unknown, label: string) {
  if (!fields(link, 'filename', 'sha256') || !nonblank(link['filename']))
    throw new Error(`The adoption ${label} link is invalid.`);
  return readJsonArtifact(new Blob([table.get(link['sha256'])]), link['filename'], label);
}

async function validateAdoption(
  raw: unknown,
  table: ProjectArtifactReader,
  revision: RevisionSnapshot,
  modelDigest: string,
  parent: RevisionSnapshot | null,
  parentDigest: string | null,
  projectId: string,
): Promise<ModelAdoptionRecord> {
  if (!isObject(raw) || !count(raw['preparedEpoch']))
    throw new Error(`R${revision.id} has an invalid adoption record.`);
  const review = raw['review'];
  if (!fields(review, 'filename', 'sha256') || !nonblank(review['filename']))
    throw new Error(`R${revision.id} has an invalid adoption review link.`);
  const [request, response] = await Promise.all([
    readOriginal(table, raw['originalRequest'], 'reconciliation request'),
    readOriginal(table, raw['originalResponse'], 'reconciliation response'),
  ]);
  const input = await importAdoptionReview(
    new Blob([table.get(review['sha256'])]),
    review['filename'],
    { request, response },
    parent?.adoption
      ? { projectId, revisionId: parent.id, model: parent.model, adoption: parent.adoption }
      : undefined,
  );
  if (
    input.blockers.length ||
    input.candidateSha256 !== modelDigest ||
    input.candidate.text !== revision.model.text ||
    input.candidate.file.name !== revision.model.file.name ||
    input.candidate.file.lastModified !== revision.model.file.lastModified ||
    replacementBlocker(parent?.model ?? null, input.feature) ||
    (parent?.adoption?.review.sha256 === input.artifact.sha256 &&
      parent.adoption.resulting.originalBytesSha256 === modelDigest)
  )
    throw new Error(`R${revision.id} does not match an eligible adopted candidate.`);
  const id = await adoptionIdentity(
    input.artifact.sha256,
    modelDigest,
    parentDigest,
    raw['preparedEpoch'],
    revision.id,
  );
  const identity = (item: RevisionSnapshot, digest: string) =>
    Object.freeze({
      revisionId: item.id,
      filename: item.model.file.name,
      originalBytesSha256: digest,
      byteSize: item.model.file.size,
    });
  const record: ModelAdoptionRecord = Object.freeze({
    id,
    preparedEpoch: raw['preparedEpoch'],
    feature: input.feature,
    safeFeature: input.safe,
    reviewPackageId: input.packageId,
    review: input.artifact,
    originalRequest: request,
    originalResponse: response,
    reconciliation: input.request,
    previous: parent && identity(parent, parentDigest!),
    resulting: identity(revision, modelDigest),
    authorization: Object.freeze({
      outstandingIssuesAcknowledged: true,
      replacementAuthorized: !!parent,
      adoptionAuthorized: true,
    }),
    validationFindings: Object.freeze(
      input.analysis.findings.map((item) => Object.freeze({ ...item })),
    ),
    timestamp: revision.timestamp,
  });
  if (!sameJson(raw, JSON.parse(JSON.stringify(adoptionData(record)))))
    throw new Error(
      `R${revision.id} adoption provenance disagrees with the verified review and history.`,
    );
  return record;
}

function readChange(
  raw: unknown,
  parent: RevisionSnapshot,
  revision: RevisionSnapshot,
): RevisionChange {
  if (
    !fields(raw, 'transaction', 'operation', 'reason', 'locations', 'validation') ||
    !nonblank(raw['transaction']) ||
    !nonblank(raw['reason']) ||
    !nonblank(raw['validation']) ||
    !['modify-property', 'rename', 'remove', 'implementation-feedback'].some(
      (operation) => operation === raw['operation'],
    ) ||
    parent.model.text === revision.model.text ||
    parent.model.file.name !== revision.model.file.name ||
    !Array.isArray(raw['locations']) ||
    !raw['locations'].length
  )
    throw new Error(`R${revision.id} has invalid controlled edit metadata.`);
  const locations = raw['locations'].map((location: unknown) => {
    if (
      !fields(location, 'path', 'offset') ||
      typeof location['path'] !== 'string' ||
      !location['path'].startsWith('$') ||
      !count(location['offset']) ||
      location['offset'] >= parent.model.text.length
    )
      throw new Error(`R${revision.id} has an invalid edit location.`);
    return Object.freeze({ path: location['path'], offset: location['offset'] });
  });
  return Object.freeze({
    transaction: raw['transaction'],
    operation: raw['operation'] as string,
    reason: raw['reason'],
    validation: raw['validation'],
    locations: Object.freeze(locations),
  });
}

async function readHistory(
  raw: unknown,
  table: ProjectArtifactReader,
  projectId: string,
): Promise<ModelSessionSnapshot> {
  if (
    !fields(raw, 'active', 'redo', 'revisions') ||
    !Array.isArray(raw['revisions']) ||
    !Array.isArray(raw['redo'])
  )
    throw new Error('The working model history is invalid.');
  const history: RevisionSnapshot[] = [];
  const digests: string[] = [];
  for (const item of raw['revisions']) {
    const id = history.length + 1;
    if (
      !fields(item, 'id', 'parent', 'timestamp', 'file', 'model', 'change', 'adoption') ||
      item['id'] !== id ||
      !timestamp(item['timestamp']) ||
      (id === 1
        ? item['parent'] !== null
        : !count(item['parent']) || item['parent'] < 1 || item['parent'] >= id) ||
      (item['change'] !== null && (id === 1 || item['adoption'] !== null)) ||
      (id > 1 && item['change'] === null && item['adoption'] === null)
    )
      throw new Error(
        `Invalid history at R${id}. Check identifiers, parents and operation records.`,
      );
    const parentId = item['parent'] as number | null;
    if (parentId !== null) {
      let reachable = id - 1;
      while (reachable > parentId) reachable = history[reachable - 1]!.parent ?? 0;
      if (reachable !== parentId)
        throw new Error(`R${id} names a parent on an abandoned revision branch.`);
    }
    const parent = parentId === null ? null : history[parentId - 1]!;
    const bytes = table.get(item['model']);
    const file = item['file'];
    if (
      !fields(file, 'name', 'size', 'lastModified') ||
      !nonblank(file['name']) ||
      file['size'] !== bytes.byteLength ||
      typeof file['lastModified'] !== 'number' ||
      !Number.isSafeInteger(file['lastModified'])
    )
      throw new Error(`R${id} model file metadata is invalid.`);
    let text: string;
    try {
      text = modelDecoder.decode(bytes);
    } catch {
      throw new Error(`R${id} model bytes are not valid UTF-8.`);
    }
    const loaded = inspectModel(
      Object.freeze({
        name: file['name'],
        size: bytes.byteLength,
        lastModified: file['lastModified'],
      }),
      text,
    );
    if ('issues' in loaded)
      throw new Error(`R${id} model is invalid. ${loaded.issues[0]?.message ?? ''}`);
    const revision = {
      id,
      parent: parentId,
      timestamp: item['timestamp'],
      model: Object.freeze(loaded.model),
    };
    const modelDigest = item['model'] as string;
    const adoption =
      item['adoption'] === null
        ? undefined
        : await validateAdoption(
            item['adoption'],
            table,
            revision,
            modelDigest,
            parent,
            parentId === null ? null : digests[parentId - 1]!,
            projectId,
          );
    const change =
      item['change'] === null ? undefined : readChange(item['change'], parent!, revision);
    history.push(Object.freeze({ ...revision, adoption, change }));
    digests.push(modelDigest);
  }
  const active = raw['active'];
  if (history.length ? !count(active) || active < 1 || active > history.length : active !== null)
    throw new Error('The active revision pointer is invalid.');
  let previous = active;
  const redo = raw['redo'].map((id: unknown) => {
    if (
      !count(id) ||
      id < 1 ||
      previous === null ||
      !count(previous) ||
      id <= previous ||
      history[id - 1]?.parent !== previous
    )
      throw new Error('The Redo path does not follow the active revision and its children.');
    previous = id;
    return id;
  });
  // A commit/adoption always starts at the end of the selected path. Undo can only
  // reach ancestors of the newest revision and leaves that path in Redo.
  if (history.length && previous !== history.length)
    throw new Error('The active revision and Redo path do not reach the latest working revision.');
  return Object.freeze({
    history: Object.freeze(history),
    active: active as number | null,
    redo: Object.freeze(redo),
  });
}

export async function readProjectPackage(blob: Blob): Promise<ProjectSnapshot> {
  const { data } = await readJsonArtifact(blob, 'project.json', 'JFramework project package');
  if (data['packageType'] !== packageType || data['formatVersion'] !== projectFormatVersion)
    throw new Error('Choose a JFramework project package in the supported 0.1 format.');
  const hasPlanning = Object.hasOwn(data, 'planning');
  if (
    !fields(
      data,
      'packageType',
      'formatVersion',
      'project',
      'snapshot',
      'model',
      'artifacts',
      ...(hasPlanning ? ['planning'] : []),
      ...(Object.hasOwn(data, 'implementationSpecifications')
        ? ['implementationSpecifications']
        : []),
      ...(Object.hasOwn(data, 'implementationFeedback') ? ['implementationFeedback'] : []),
      ...(Object.hasOwn(data, 'implementationResults') ? ['implementationResults'] : []),
      ...(Object.hasOwn(data, 'designHandoffs') ? ['designHandoffs'] : []),
      ...(Object.hasOwn(data, 'visualDesigns') ? ['visualDesigns'] : []),
      ...(Object.hasOwn(data, 'solutionDesigns') ? ['solutionDesigns'] : []),
    )
  )
    throw new Error('The project package manifest is invalid.');
  const project = data['project'];
  const snapshot = data['snapshot'];
  if (
    !fields(project, 'id', 'name', 'description', 'createdAt') ||
    typeof project['id'] !== 'string' ||
    !/^PRJ-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(project['id']) ||
    !nonblank(project['name']) ||
    typeof project['description'] !== 'string' ||
    !timestamp(project['createdAt']) ||
    !fields(snapshot, 'timestamp', 'studioVersion') ||
    !timestamp(snapshot['timestamp']) ||
    typeof snapshot['studioVersion'] !== 'string' ||
    !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(snapshot['studioVersion']) ||
    snapshot['timestamp'] < project['createdAt']
  )
    throw new Error('The project identity or snapshot metadata is invalid.');
  const table = await ProjectArtifactReader.validate(data['artifacts']);
  const model = await readHistory(data['model'], table, project['id']);
  const planning = hasPlanning
    ? validatePlanning(data['planning'], project['id'], model)
    : undefined;
  const designs = Object.hasOwn(data, 'solutionDesigns')
    ? await decodeDesigns(data['solutionDesigns'], table, planning, model)
    : undefined;
  const specifications = Object.hasOwn(data, 'implementationSpecifications')
    ? await restore(data['implementationSpecifications'], table, project['id'])
    : undefined;
  const visualDesigns = Object.hasOwn(data, 'visualDesigns')
    ? await readPortfolio(data['visualDesigns'], table, project['id'], model, planning)
    : undefined;
  const context = {
    projectId: project['id'],
    model,
    planning,
    designs,
    visualDesigns,
    specifications: specifications ?? [],
  };
  await verifyDesignSpecifications(context);
  const handoffs = Object.hasOwn(data, 'designHandoffs')
    ? await restoreRequests(data['designHandoffs'], table, context)
    : undefined;
  const attempts = Object.hasOwn(data, 'implementationResults')
    ? await restoreAttempts(data['implementationResults'], table, handoffs ?? [])
    : undefined;
  const records = await readFeedback(
    data['implementationFeedback'],
    table,
    context,
    attempts ?? [],
  );
  table.checkAllReferenced();
  if (!hasPlanning && model.history.some((row) => row.adoption?.reconciliation.evolution?.planning))
    throw new Error('Missing planning records for adopted change.');
  return {
    ...(specifications ? { specifications } : {}),
    ...(planning ? { planning } : {}),
    ...(designs ? { designs } : {}),
    ...(visualDesigns ? { visualDesigns } : {}),
    ...(handoffs ? { handoffs } : {}),
    ...(attempts ? { attempts } : {}),
    ...(records.length ? { implementationFeedback: records } : {}),
    project: Object.freeze({
      id: project['id'],
      name: project['name'],
      description: project['description'],
      createdAt: project['createdAt'],
    }),
    snapshot: Object.freeze({
      timestamp: snapshot['timestamp'],
      studioVersion: snapshot['studioVersion'],
    }),
    model,
    artifactCount: (data['artifacts'] as unknown[]).length,
  };
}

export async function writeProjectPackage(
  project: ProjectMetadata,
  model: ModelSessionSnapshot,
  planning?: Planning,
  designs?: readonly import('../solution-design/design').Design[],
  specifications?: History,
  visualDesigns?: Portfolio,
  handoffs?: Handoffs,
  attempts?: Attempts,
  implementationFeedback?: readonly Feedback[],
): Promise<ProjectDownload> {
  const table = new ProjectArtifactWriter();
  const revisions = [];
  for (const { id, parent, timestamp, model: snapshot, change, adoption } of model.history) {
    if (adoption) {
      for (const artifact of [
        adoption.review,
        adoption.originalRequest,
        adoption.originalResponse,
      ]) {
        const digest = await table.add(new Uint8Array(await artifact.blob.arrayBuffer()));
        if (digest !== artifact.sha256) throw new Error(`R${id} has a changed adoption artifact.`);
      }
    }
    revisions.push({
      id,
      parent,
      timestamp,
      file: snapshot.file,
      model: await table.add(encoder.encode(snapshot.text)),
      change: change ?? null,
      adoption: adoption ? adoptionData(adoption) : null,
    });
  }
  const data = {
    packageType,
    formatVersion: projectFormatVersion,
    project,
    snapshot: { timestamp: new Date().toISOString(), studioVersion: version },
    model: { active: model.active, redo: model.redo, revisions },
    ...(designs?.length ? { solutionDesigns: await encodeDesigns(designs, table) } : {}),
    ...(specifications?.length
      ? { implementationSpecifications: await persist(specifications, table) }
      : {}),
    ...(visualDesigns?.length ? { visualDesigns: await savePortfolio(visualDesigns, table) } : {}),
    ...(implementationFeedback?.length
      ? {
          implementationFeedback: await saveFeedback(implementationFeedback, attempts ?? [], table),
        }
      : {}),
    ...(attempts?.length ? { implementationResults: await saveAttempts(attempts, table) } : {}),
    ...(handoffs?.length ? { designHandoffs: await saveRequests(handoffs, table) } : {}),
    artifacts: table.entries(),
    ...(planning ? { planning } : {}),
  };
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
  const validated = await readProjectPackage(blob);
  const filename = project.name
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 100);
  return {
    filename: `${filename || 'Project'}.jframework-project.json`,
    blob,
    snapshot: validated,
  };
}
