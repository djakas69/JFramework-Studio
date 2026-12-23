import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectWorkspace } from '../../features/projects/project-workspace';
import { emptyDraft } from '../../features/model-explorer/editing/candidate-document';
import { ModelTransactions } from '../../features/model-explorer/editing/model-transactions';
import { AdoptionStore } from '../ai-workspace/adoption/adoption-store';
import { AnalysisStore } from '../analysis/analysis-store';
import { SemanticModel } from '../model/semantic-model';
import { readProjectPackage, type ProjectDownload } from './project-package';
import { ProjectWorkspaceStore } from './project-workspace-store';

const reviewName = 'FEAT-001.model-reconciliation-review.v0.1.json';
const candidateName = 'FEAT-001.candidate-model.json';
const original = readFileSync('MVP/11/' + candidateName, 'utf8');
const review = readFileSync('MVP/13/' + reviewName, 'utf8');
const reconciled = readFileSync('MVP/13/FEAT-001.reconciled-candidate-model.json', 'utf8');
const reviewSha = 'e2dbe486f62d4d5001447b9406b68a436e15eba2e68ddecaf7841b45ce384677';
const candidateSha = '7ebd0128ce412154f023b70a822d8f5cdc484fdb70fa963693d65af9cfaf7467';
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const allowed = () => true;
const refused = () => false;

interface MutablePackage {
  formatVersion: string;
  artifacts: { sha256: string; base64: string }[];
  model: {
    active: number;
    redo: number[];
    revisions: {
      id: number;
      parent: number | null;
      adoption: {
        reviewPackageId: string;
        originalRequest: { sha256: string };
      };
    }[];
  };
}

describe('Portable project persistence', () => {
  let project: ProjectWorkspaceStore;
  let adoption: AdoptionStore;
  let semantic: SemanticModel;

  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    project = TestBed.inject(ProjectWorkspaceStore);
    adoption = TestBed.inject(AdoptionStore);
    semantic = TestBed.inject(SemanticModel);
  });
  afterEach(() => vi.unstubAllGlobals());

  async function save(): Promise<ProjectDownload> {
    let download: ProjectDownload | undefined;
    expect(
      await project.save((result) => {
        download = result;
      }),
    ).toBe(true);
    return download!;
  }

  async function adopt(replacement = false): Promise<void> {
    expect(await adoption.importFile(new File([review], reviewName))).toBe(true);
    expect(await adoption.prepare()).toBe(true);
    adoption.acknowledgeIssues(true);
    if (replacement) adoption.authorizeReplacement(true);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(true);
  }

  async function replacement(): Promise<ProjectDownload> {
    expect(await project.models.importFile(new File([original], candidateName))).toBe(true);
    expect(project.create('FEAT-001', 'Replacement case', true, refused)).toBe(true);
    await adopt(true);
    return save();
  }

  const file = (download: ProjectDownload) => new File([download.blob], download.filename);

  it('creates, saves, closes and reopens an empty project through the rendered workspace', async () => {
    const fixture = TestBed.createComponent(ProjectWorkspace);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      [...root.querySelectorAll('button')]
        .find((item) => item.textContent.trim() === label)!
        .click();
      fixture.detectChanges();
    };
    click('New Project');
    root.querySelector<HTMLInputElement>('input[type=text]')!.value = 'Empty fixture';
    click('Create Empty Project');
    expect(root.textContent).toContain('Empty fixture');
    expect(project.dirty()).toBe(true);

    let bytes: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      bytes = blob as Blob;
      return 'blob:project-test';
    });
    const clickLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      click('Save Project');
      await vi.waitFor(() => expect(clickLink).toHaveBeenCalledOnce());
      await fixture.whenStable();
      expect(project.dirty()).toBe(false);
      expect(root.textContent).toContain('Download requested');
      click('Close Project');
      expect(root.textContent).toContain('No project open');

      const input = root.querySelector<HTMLInputElement>('#project-file')!;
      Object.defineProperty(input, 'files', { value: [new File([bytes!], 'Restored.json')] });
      input.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(project.project()?.filename).toBe('Restored.json'));
      await fixture.whenStable();
      expect(root.textContent).toContain('Empty fixture');
      expect(project.models.history()).toEqual([]);
      expect(project.dirty()).toBe(false);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it.each([
    [474, '474 bytes'],
    [845694, '825.9 KiB · 845694 bytes'],
  ])('renders the snapshot size for a %i-byte project', async (bytes, expected) => {
    expect(project.create('Fixture', '', false, refused)).toBe(true);
    const download = await save();
    const text = (await download.blob.text()).trimEnd().padEnd(bytes);
    const source = new File([text], download.filename);
    expect(source.size).toBe(bytes);
    expect(await project.open(source, refused)).toBe(true);

    const fixture = TestBed.createComponent(ProjectWorkspace);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const label = [...root.querySelectorAll('dt')].find(
      (item) => item.textContent.trim() === 'Export size',
    );
    expect(label?.nextElementSibling?.textContent?.trim()).toBe(expected);
  });

  it('promotes an existing model without changing its identity, including UTF-8 BOM and CRLF bytes', async () => {
    const exact =
      '\uFEFF{\r\n"businessRules":[{"id":"BR-001","statement":"Željeni sadržaj"}]\r\n}\r\n';
    const source = new File([exact], 'Working.json', { lastModified: -100 });
    await project.models.importFile(source);
    const loaded = project.models.model();
    const epoch = project.models.revision();
    expect(project.create('Portable', '', true, refused)).toBe(true);
    expect(project.models.model()).toBe(loaded);
    const download = await save();
    expect(project.models.revision()).toBe(epoch);
    const snapshot = await readProjectPackage(download.blob);
    expect(snapshot.model.history[0]?.model.text).toBe(exact);
    expect(snapshot.model.history[0]?.model.file).toEqual(loaded?.file);
    expect(snapshot.model.active).toBe(1);
    expect(snapshot.artifactCount).toBe(1);
  });

  it('round-trips an initial adoption and independently verifies its exact source package', async () => {
    project.create('Initial adoption', '', false, refused);
    await adopt();
    const id = project.models.activeAdoption()?.id;
    expect(adoption.prepareExport()).toBe(true);
    adoption.approveExport(true);
    const adoptionPackage = await adoption.approvedDownloads()!.package.blob.text();
    const exported = await save();
    expect(exported.snapshot.artifactCount).toBe(4);
    expect(project.close(refused)).toBe(true);
    expect(project.models.session()).toMatchObject({ active: null, history: [], redo: [] });
    expect(await project.open(file(exported), refused)).toBe(true);
    const record = project.models.activeAdoption()!;
    expect(record.id).toBe(id);
    expect(record.previous).toBeNull();
    expect(record.review.byteSize).toBe(343238);
    expect(hash(Buffer.from(await record.review.blob.arrayBuffer()))).toBe(reviewSha);
    expect(record.resulting).toMatchObject({ byteSize: 26425, originalBytesSha256: candidateSha });
    expect(project.models.model()?.text).toBe(reconciled);
    expect(semantic.index()?.summary).toMatchObject({ elements: 40, resolved: 20 });
    expect(adoption.context()).toBeNull();
    expect(adoption.exportApproved()).toBe(false);
    expect(adoption.prepareExport()).toBe(true);
    expect(adoption.approvedDownloads()).toBeNull();
    adoption.approveExport(true);
    expect(hash(await adoption.approvedDownloads()!.model.blob.text())).toBe(candidateSha);
    expect(await adoption.approvedDownloads()!.package.blob.text()).toBe(adoptionPackage);
  });

  it('preserves replacement, Undo and Redo state without creating revisions or restoring approvals', async () => {
    const latest = await replacement();
    const record = project.models.activeAdoption()!;
    expect(adoption.prepareExport()).toBe(true);
    adoption.approveExport(true);
    expect(await project.open(file(latest), refused)).toBe(true);
    expect(adoption.exportApproved()).toBe(false);
    expect(project.models.activeId()).toBe(2);
    expect(project.models.activeAdoption()?.reviewPackageId).toBe(record.reviewPackageId);
    expect(project.models.undo()).toBe(true);
    expect(project.models.model()?.text).toBe(original);
    expect(project.dirty()).toBe(true);
    expect(project.models.redo()).toBe(true);
    expect(project.dirty()).toBe(false);
    expect(project.models.undo()).toBe(true);
    const undone = await save();
    expect(project.close(refused)).toBe(true);
    expect(await project.open(file(undone), refused)).toBe(true);
    expect(project.models.activeId()).toBe(1);
    expect(project.models.canRedo()).toBe(true);
    expect(project.models.redo()).toBe(true);
    expect(project.models.history().map(({ id, parent }) => [id, parent])).toEqual([
      [1, null],
      [2, 1],
    ]);
    expect(project.models.activeAdoption()?.id).toBe(record.id);
    expect(project.models.activeAdoption()?.review.data['functionalVerification']).toEqual(
      record.review.data['functionalVerification'],
    );
    expect(project.models.activeAdoption()?.review.data['unresolvedIssues']).toEqual(
      record.review.data['unresolvedIssues'],
    );
  });

  it('persists controlled edits and abandoned branches with their original parents', async () => {
    await project.models.importFile(
      new File(['{"conceptualModel":[{"id":"X","description":"Before"}]}'], 'Editing.json'),
    );
    project.create('Edit history', '', true, refused);
    const transactions = TestBed.inject(ModelTransactions);
    const edit = (name: string) => {
      const element = semantic.index()!.elements[0]!;
      expect(
        transactions.prepare({
          ...emptyDraft,
          operation: 'rename',
          elementOffset: element.identityOffset,
          value: name,
          reason: 'Record a rename',
        }),
      ).toBeNull();
      expect(transactions.analyze()).toBe(true);
      expect(transactions.preview()).toBe(true);
      expect(transactions.validate()).toBe(true);
      expect(transactions.approve(true)).toBe(true);
      expect(transactions.commit()).toBe(true);
    };
    edit('Y');
    project.models.undo();
    edit('Z');
    const exported = await save();
    expect(await project.open(file(exported), refused)).toBe(true);
    expect(
      project.models.history().map(({ id, parent, change }) => [id, parent, change?.transaction]),
    ).toEqual([
      [1, null, undefined],
      [2, 1, 'TX-1'],
      [3, 1, 'TX-2'],
    ]);
    expect(semantic.index()?.elements[0]?.identifier).toBe('Z');
    expect(project.models.canRedo()).toBe(false);
    edit('W');
    expect(project.models.history()[3]?.change?.transaction).toBe('TX-3');
    const withBranch = await save();
    const forged: MutablePackage = JSON.parse(await withBranch.blob.text());
    forged.model.revisions[3]!.parent = 2;
    await expect(readProjectPackage(new Blob([JSON.stringify(forged)]))).rejects.toThrow(
      /parent on an abandoned revision branch/,
    );
  });

  it('deduplicates identical exact model bytes across history', async () => {
    const first = '{"conceptualModel":[{"id":"X"}]}';
    await project.models.importFile(new File([first], 'Working.json'));
    project.create('Deduplication', '', true, refused);
    const transactions = TestBed.inject(ModelTransactions);
    for (const value of ['Y', 'X']) {
      expect(
        transactions.prepare({
          ...emptyDraft,
          operation: 'rename',
          elementOffset: semantic.index()!.elements[0]!.identityOffset,
          value,
          reason: 'Edit fixture',
        }),
      ).toBeNull();
      transactions.analyze();
      transactions.preview();
      expect(transactions.validate()).toBe(true);
      transactions.approve(true);
      expect(transactions.commit()).toBe(true);
    }
    const result = await save();
    expect(result.snapshot.artifactCount).toBe(2);
    expect(result.snapshot.model.history.map((item) => item.model.text)).toEqual([
      first,
      '{"conceptualModel":[{"id":"Y"}]}',
      first,
    ]);
  });

  it.each([
    [
      'unsupported package version',
      (value: MutablePackage) => {
        value.formatVersion = '9';
      },
      /supported 0.1/,
    ],
    [
      'checksum mismatch',
      (value: MutablePackage) => {
        const artifact = value.artifacts.find(
          (item: { sha256: string }) => item.sha256 === reviewSha,
        )!;
        artifact.base64 = (artifact.base64[0] === 'A' ? 'B' : 'A') + artifact.base64.slice(1);
      },
      /failed byte count, SHA-256/,
    ],
    [
      'duplicate revisions',
      (value: MutablePackage) => {
        value.model.revisions[1].id = 1;
      },
      /invalid history/i,
    ],
    [
      'invalid active revision',
      (value: MutablePackage) => {
        value.model.active = 9;
      },
      /active revision pointer/i,
    ],
    [
      'invalid Redo path',
      (value: MutablePackage) => {
        value.model.redo = [1];
      },
      /redo path/i,
    ],
    [
      'invalid parent',
      (value: MutablePackage) => {
        value.model.revisions[1].parent = 2;
      },
      /invalid history/i,
    ],
    [
      'inconsistent active path',
      (value: MutablePackage) => {
        value.model.active = 1;
      },
      /latest working revision/i,
    ],
    [
      'forged adoption provenance',
      (value: MutablePackage) => {
        value.model.revisions[1].adoption.reviewPackageId = 'MRV-forged';
      },
      /provenance disagrees/i,
    ],
    [
      'missing original artifact',
      (value: MutablePackage) => {
        const digest = value.model.revisions[1].adoption.originalRequest.sha256;
        value.artifacts = value.artifacts.filter(
          (item: { sha256: string }) => item.sha256 !== digest,
        );
      },
      /required project artifact/i,
    ],
  ] as const)('rejects %s without replacing any active state', async (_label, mutate, message) => {
    const exported = await replacement();
    const before = project.project();
    const model = project.models.session();
    const record = project.models.activeAdoption();
    const malformed = JSON.parse(await exported.blob.text());
    mutate(malformed);
    const confirm = vi.fn(allowed);
    expect(await project.open(new File([JSON.stringify(malformed)], 'Invalid.json'), confirm)).toBe(
      false,
    );
    expect(project.message()?.text).toMatch(message);
    expect(confirm).not.toHaveBeenCalled();
    expect(project.project()).toBe(before);
    expect(project.models.session()).toBe(model);
    expect(project.models.activeAdoption()).toBe(record);
  });

  it('requires confirmation for unexported project changes and standalone model replacement', async () => {
    project.create('Saved', '', false, refused);
    const saved = await save();
    project.close(refused);
    await project.models.importFile(new File([original], candidateName));
    expect(await project.open(file(saved), refused)).toBe(false);
    expect(project.models.model()?.text).toBe(original);
    expect(project.create('Unsaved', '', true, refused)).toBe(true);
    expect(project.close(refused)).toBe(false);
    expect(await project.open(file(saved), refused)).toBe(false);
    expect(project.dirty()).toBe(true);
    expect(await project.open(file(saved), allowed)).toBe(true);
    expect(project.models.model()).toBeNull();
    expect(project.dirty()).toBe(false);
  });

  it('leaves a changed snapshot dirty when a download cannot be requested', async () => {
    project.create('Download failed', '', false, refused);
    expect(
      await project.save(() => {
        throw new Error('Download unavailable.');
      }),
    ).toBe(false);
    expect(project.dirty()).toBe(true);
    expect(project.project()?.savedInfo).toBeNull();
    expect(project.message()?.text).toMatch(/unavailable/);
  });

  it('discards a prepared download if the active working model changes during validation', async () => {
    project.create('Concurrent change', '', false, refused);
    const request = vi.fn();
    const pending = project.save(request);
    await project.models.importFile(new File([original], candidateName));
    expect(await pending).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(project.dirty()).toBe(true);
    expect(project.models.model()?.text).toBe(original);
  });

  it('clears the attached source report and adoption state when a replacement is restored', async () => {
    const latest = await replacement();
    const analysis = TestBed.inject(AnalysisStore);
    await analysis.importFile(new File(['Solution: Test\nProjects: 1\n'], 'report.txt'));
    expect(analysis.document()).not.toBeNull();
    await project.open(file(latest), refused);
    expect(analysis.document()).toBeNull();
    expect(adoption.context()).toBeNull();
    expect(project.models.activeAdoption()?.resulting.originalBytesSha256).toBe(candidateSha);
  });
});
