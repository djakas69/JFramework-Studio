import {
  prepare,
  origin,
  contract,
  validateResponse,
  choices,
  canLink,
  linked,
  type Design,
  type Review,
} from '../solution-design/design';
import { safe, planningScope, digest } from '../solution-design/context';
import { readJsonArtifact } from '../ai-workspace/artifact-json';
import { SolutionDesigner } from '../../features/solution-designer/solution-designer';
import { ActivatedRoute } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { ProjectWorkspaceStore } from '../project/project-workspace-store';
import { readProjectPackage, type ProjectDownload } from '../project/project-package';
import { BusinessRequests } from '../../features/business-requests/business-requests';
import { designRoute, handoffBlocker, PlanningStore } from './planning-store';
import {
  catalog,
  investigation,
  linkOf,
  linkKey,
  transition,
  validateDependencies,
  validatePlanning,
  type PlanItem,
  type BusinessRequest,
} from './change-plan';
import { planningContext } from '../../features/business-requests/planning-context';

const testModel = {
  featureScope: { identifier: 'F-77', name: 'Account recovery' },
  behaviourModel: {
    workflows: [
      {
        id: 'W-7',
        name: 'Observed recovery',
        classification: 'observedSourceFact',
        steps: [
          {
            id: 'ACT-4',
            name: 'Observe event',
            evidence: { artifact: 'baseline', lines: [12, 15] },
          },
        ],
      },
    ],
  },
  businessRules: [
    {
      id: 'RULE-77',
      name: 'No personal data',
      classification: 'developerIntent',
      constraintCategory: 'Privacy',
      statement: 'Exclude sensitive recovery data.',
      scopeTarget: 'Recovery',
      governingDecision: { decisionId: 'INT-7', revision: 2 },
    },
  ],
  developerIntent: {
    decisions: [
      {
        id: 'INT-7',
        revision: 2,
        status: 'Approved',
        type: 'Change',
        title: 'Limit personal data',
      },
    ],
  },
  functionalVerificationModel: {
    scenarios: [
      {
        id: 'V-9',
        basis: 'RULE-77',
        scenario: 'Review protected records.',
        status: 'proposedNotExecuted',
      },
    ],
  },
};
const stamp = () => new Date().toISOString();
const agree = () => true;

describe('Change planning for the current model', () => {
  let store: PlanningStore;
  let projects: ProjectWorkspaceStore;
  const snapshot = async () => {
    let portable: ProjectDownload | undefined;
    expect(await projects.save((download) => (portable = download)), projects.message()?.text).toBe(
      true,
    );
    return portable!;
  };
  const request = (): BusinessRequest => ({
    id: 'BRQ-' + crypto.randomUUID(),
    title: 'Audit recovery',
    description: 'Record account recovery.',
    rationale: 'Provide independent evidence.',
    ...investigation(),
    features: [store.feature()!.id],
    created: stamp(),
    modified: stamp(),
    status: 'Draft',
    plan: null,
  });
  const item = (): PlanItem => ({
    id: 'ITEM-' + crypto.randomUUID(),
    operation: 'Add target workflow',
    target: null,
    proposal: 'Record recovery events.',
    rationale: 'Keep an audit trail.',
    status: 'Proposed',
    dependencies: [],
    result: null,
    ...investigation(),
    solution: 'Known solution',
  });
  const planned = (): BusinessRequest => ({
    ...request(),
    status: 'Under analysis',
    plan: {
      id: 'PLAN-' + crypto.randomUUID(),
      ...store.binding(),
      selected: [{ id: 'RULE-77', category: 'Business rule' }],
      objective: '',
      questions: 'Which events?',
      decisions: 'Choose a sink.',
      researchNeeds: 'Assess retention.',
      items: [item()],
    },
  });
  beforeEach(async () => {
    vi.stubGlobal('crypto', webcrypto);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    projects = TestBed.inject(ProjectWorkspaceStore);
    store = TestBed.inject(PlanningStore);
    expect(
      await projects.models.importFile(new File([JSON.stringify(testModel)], 'recovery.json')),
    ).toBe(true);
    expect(projects.create('Account recovery', '', true, agree)).toBe(true);
  });
  afterEach(() => vi.unstubAllGlobals());

  describe('Solution design', () => {
    it('requires explicit incorporation, preserves manual solutions and blocks stale rendered preferences', async () => {
      const b = planned(),
        i = b.plan!.items[0]!;
      store.save(b);
      const project = projects.project()!;
      const route = TestBed.inject(ActivatedRoute);
      vi.spyOn(route.snapshot.queryParamMap, 'get').mockImplementation(
        (key) =>
          (
            ({
              project: project.metadata.id,
              request: b.id,
              plan: b.plan!.id,
              item: i.id,
            }) as Record<string, string>
          )[key] ?? null,
      );
      const view = TestBed.createComponent(SolutionDesigner),
        root: HTMLElement = view.nativeElement;
      const render = async () => {
        view.detectChanges();
        await view.whenStable();
        view.detectChanges();
      };
      const button = (part: string) =>
        [...root.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(part))!;
      function fill(index: number, value: string) {
        const box = root.querySelectorAll('textarea')[index]!;
        box.value = value;
        box.dispatchEvent(new Event('input'));
        view.detectChanges();
      }
      await render();
      button('Prepare request').click();
      await vi.waitFor(() => expect(projects.project()?.designs?.length).toBe(1));
      await render();
      fill(1, 'Developer option');
      button('Record developer solution').click();
      await render();
      fill(2, 'Retain event metadata only');
      button('Record review').click();
      await render();
      const design = projects.project()!.designs![0]!;
      const preference = design.reviews[0]!;
      expect(preference.rationale).toBe('Retain event metadata only');
      expect(design.incorporated).toHaveLength(0);
      fill(2, 'Check retention requirements before implementation');
      expect(button('Record review').disabled).toBe(false);
      expect(button('Incorporate').disabled).toBe(false);
      store.save({ ...b, description: 'Changed requirement' });
      await render();
      expect(root.textContent).toContain('Outdated context');
      expect(view.componentInstance.notes().trim()).toBe(
        'Check retention requirements before implementation',
      );
      expect(button('Record review').disabled).toBe(true);
      expect(button('Incorporate').disabled).toBe(true);

      // Exercise the command guards independently of the disabled controls.
      view.componentInstance.review('manual', design.manual[0]!);
      view.componentInstance.incorporate(preference);
      expect(projects.project()!.designs![0]!.reviews).toEqual([preference]);
      expect(projects.project()!.designs![0]!.incorporated).toHaveLength(0);
      expect(store.requests()[0]!.plan!.items[0]!.result).toBeNull();
    });
    const create = async () => {
      const b = planned(),
        i = b.plan!.items[0]!;
      i.question = 'How to store recovery events?';
      store.save(b);
      return prepare(
        projects.project()!.metadata.id,
        b,
        i,
        store.models.model()!,
        store.index()!,
        'password=hidden',
      );
    };
    const advisory = (d: Design) => ({
      ...contract,
      origin: origin(d),
      requestSha256: d.request.sha256,
      responseId: 'TEST-RESPONSE',
      conclusion: 'alternatives',
      alternatives: [
        { ...contract.alternatives[0], id: 'one', modelReferences: ['RULE-77', 'unknown'] },
      ],
    });
    const artifact = (raw: unknown) =>
      readJsonArtifact(new Blob([JSON.stringify(raw)]), 'review.json', 'proposal');
    it('exports scoped declarations and source facts separately from proposals and removes sensitive fields', async () => {
      const d = await create();
      expect(d.request.text).toContain('Observe event');
      expect(d.request.text).toContain('Exclude sensitive recovery data.');
      expect(d.request.data['technicalQuestion']).toBe('How to store recovery events?');
      expect(d.request.text).not.toContain('hidden');
      expect(
        safe({ password: 'secret', nested: ['Bearer xyz', 'Keep passwords out of logs.'] }),
      ).toEqual({ nested: ['[redacted]', 'Keep passwords out of logs.'] });
      expect(origin(d).modelSha256).toBe(await digest(store.models.model()!.text));
    });
    it('binds exact bytes, all identities and the revision before accepting an advisory file', async () => {
      const d = await create(),
        raw = advisory(d);
      for (const key of Object.keys(raw.origin)) {
        const bad = await artifact({ ...raw, origin: { ...raw.origin, [key]: 'wrong' } });
        expect(() => validateResponse(d, bad)).toThrow();
      }
      for (const change of [
        { requestSha256: '0'.repeat(64) },
        { version: '1' },
        { extra: true },
        { alternatives: [] },
        { alternatives: [...raw.alternatives, ...raw.alternatives] },
        { findings: [{ claim: 'Unsupported' }] },
      ]) {
        const bad = await artifact({ ...raw, ...change });
        expect(() => validateResponse(d, bad)).toThrow();
      }
      expect(d.responses).toHaveLength(0);
    });
    it('retains unresolved references and handles calls for clarification without proposals', async () => {
      const d = await create(),
        raw = advisory(d);
      const file = await artifact({ ...raw, conclusion: 'clarification', alternatives: [] });
      const next = validateResponse(d, file);
      expect(choices(next)).toEqual([]);
      expect(() => validateResponse(next, file)).toThrow();
      expect(
        choices(validateResponse(d, await artifact(raw)))[0]?.option.modelReferences,
      ).toContain('unknown');
    });
    it('invalidates linked planning context for dependency and request edits while ignoring unrelated items', async () => {
      const b = planned(),
        i = b.plan!.items[0]!,
        dep = item(),
        other = item();
      i.dependencies = [dep.id];
      b.plan!.items.push(dep, other);
      const hash = () => digest(JSON.stringify(planningScope(b, i)));
      const base = await hash();
      other.proposal += ' unrelated';
      expect(await hash()).toBe(base);
      dep.constraints = 'New policy';
      expect(await hash()).not.toBe(base);
      dep.constraints = '';
      b.description += ' revised';
      expect(await hash()).not.toBe(base);
    });
    it('keeps recommendations separate and requires a current developer preference', async () => {
      const d = await create(),
        record = validateResponse(d, await artifact(advisory(d)));
      const review: Review = {
        id: 'review',
        source: 'TEST-RESPONSE',
        alternative: 'one',
        decision: 'Prefer',
        rationale: 'Check retention first.',
      };
      const reviewed = { ...record, reviews: [review] };
      expect(canLink(reviewed, review)).toBe(true);
      expect(
        canLink(
          { ...reviewed, reviews: [review, { ...review, id: 'later', decision: 'Reject' }] },
          review,
        ),
      ).toBe(false);
      expect(record.reviews).toEqual([]);
    });
    it('round trips the advisory files and planning link without changing the model or the original proposal', async () => {
      const d = await create(),
        file = await artifact(advisory(d));
      const original = store.models.model()!;
      const record = {
        ...validateResponse(d, file),
        reviews: [
          {
            id: 'dev',
            source: 'TEST-RESPONSE',
            alternative: 'one',
            decision: 'Prefer' as const,
            rationale: 'Review retention.',
          },
        ],
        incorporated: ['dev'],
      };
      expect(projects.updateDesigns([record])).toBe(true);
      expect(projects.dirty()).toBe(true);
      const portable = await snapshot(),
        restored = await readProjectPackage(portable.blob);
      expect(restored.designs?.[0]?.responses[0]?.text).toBe(file.text);
      expect(restored.model.history[0]?.model.text).toBe(original.text);
      expect(linked(restored.designs!, origin(d).itemId)[0]?.review.rationale).toBe(
        'Review retention.',
      );
      const broken = JSON.parse(await portable.blob.text());
      broken.solutionDesigns[0].reviews[0].alternative = 'wrong';
      await expect(readProjectPackage(new Blob([JSON.stringify(broken)]))).rejects.toThrow();
    });
    it('keeps previously saved projects free of a required solution section', async () => {
      const portable = await snapshot();
      expect((await readProjectPackage(portable.blob)).designs).toBeUndefined();
    });
  });
  it('requires explicit lifecycle decisions and separates readiness from unresolved research', () => {
    const initial = request();
    expect(() => transition(initial, 'In semantic design')).toThrow();
    const analyzing = transition(initial, 'Under analysis');
    expect(() => transition(analyzing, 'Ready for semantic design')).toThrow();
    const research = transition(analyzing, 'Requires technical research');
    expect(transition(research, 'Requires clarification').status).toBe('Requires clarification');
    const known = planned();
    const ready = transition(known, 'Ready for semantic design');
    const designing = transition(ready, 'In semantic design');
    expect(designing.plan!.items[0]!.result).toBeNull();
    expect(transition(designing, 'Closed').status).toBe('Closed');
    expect(
      handoffBlocker(designing, {
        ...item(),
        solution: 'Requires technical research',
        research: 'Findings recorded',
      }),
    ).toMatch(/research/i);
    expect(handoffBlocker(designing, { ...item(), solution: 'Requires clarification' })).toMatch(
      /clarification/i,
    );
  });

  it('resolves model-derived relationships, evidence, and designer capabilities without changing the model', () => {
    const here = store.index()!;
    const selected = ['RULE-77', 'W-7', 'ACT-4'].map((id) =>
      here.elements.find((element) => element.identifier === id)!,
    );
    const facts = planningContext(here, store.models.model()!, selected);
    expect(facts.declared.some((ref) => ref.identifier === 'INT-7')).toBe(true);
    expect(facts.decisions.map((value) => value.identifier)).toContain('INT-7');
    expect(facts.scenarios.map((value) => value.identifier)).toContain('V-9');
    expect(facts.evidence.map((value) => value.identifier)).toContain('ACT-4');
    const rules = catalog(here);
    const rule = linkOf(selected[0]!);
    expect(rules.get(linkKey(rule))?.description).toBe('Exclude sensitive recovery data.');
    expect(
      designRoute({ ...item(), operation: 'Modify existing business rule', target: rule }, rules),
    ).toBe('/feature-designer');
    expect(designRoute(item(), rules)).toBe('/workflow-designer');
    expect(designRoute({ ...item(), operation: 'Add business rule' }, rules)).toBeNull();
    expect(designRoute({ ...item(), operation: 'Review verification scenario' }, rules)).toBeNull();
    expect(store.models.activeId()).toBe(1);
  });

  it('preserves stable request, plan, research and dependency IDs across save and restore with identical model and artifact tables', async () => {
    const old = JSON.parse(await (await snapshot()).blob.text());
    expect(old.planning).toBeUndefined();
    const origin = projects.models.session();
    const entry = planned();
    const change = entry.plan!.items[0]!;
    entry.plan!.items.push({
      ...item(),
      operation: 'Resolve technical decision',
      solution: 'Requires technical research',
      question: 'Which storage?',
      constraints: 'Privacy',
      evidence: 'Baseline ranges available',
      decision: 'Determine ownership',
      research: 'In progress',
      dependencies: [change.id],
    });
    store.save(entry);
    expect(projects.dirty()).toBe(true);
    expect(projects.models.session()).toBe(origin);
    const first = store.requests()[0]!;
    store.save({ ...first, title: 'Revised request' });
    expect(store.requests()[0]!.modified > first.modified).toBe(true);
    const saved = await snapshot();
    expect(projects.dirty()).toBe(false);
    const raw = JSON.parse(await saved.blob.text());
    expect(raw.model).toEqual(old.model);
    expect(raw.artifacts).toEqual(old.artifacts);
    expect(raw.planning.requests[0].plan.selected).toEqual([
      { id: 'RULE-77', category: 'Business rule' },
    ]);
    expect(JSON.stringify(raw.planning)).not.toContain('Exclude sensitive recovery data.');
    const prior = store.requests();
    expect(projects.close(agree)).toBe(true);
    expect(store.requests()).toEqual([]);
    expect(await projects.open(new File([saved.blob], saved.filename), agree)).toBe(true);
    expect(store.requests()).toEqual(prior);
    expect(store.stale(store.requests()[0]!.plan!)).toBe(false);
  });

  it.each(['0.15.0', '0.16.0', '0.17.0'])(
    'allows a %s snapshot without a planning extension',
    async (version) => {
      const pkg = JSON.parse(await (await snapshot()).blob.text());
      pkg.snapshot.studioVersion = version;
      expect((await readProjectPackage(new Blob([JSON.stringify(pkg)]))).planning).toBeUndefined();
    },
  );

  it('rejects duplicate IDs, foreign ownership, invalid timelines, unresolved selectors, illegal dependencies and forged adoption links', async () => {
    const entry = planned();
    store.save(entry);
    const original = JSON.parse(await (await snapshot()).blob.text());
    for (const alter of [
      (data: typeof original) => (data.planning.projectId = 'PRJ-' + crypto.randomUUID()),
      (data: typeof original) => data.planning.requests.push(data.planning.requests[0]),
      (data: typeof original) => (data.planning.requests[0].modified = '1990-01-01T00:00:00.000Z'),
      (data: typeof original) => (data.planning.requests[0].status = 'Implemented'),
      (data: typeof original) => (data.planning.requests[0].plan.selected[0].id = 'missing'),
      (data: typeof original) =>
        (data.planning.requests[0].plan.items[0].dependencies = ['absent']),
      (data: typeof original) =>
        (data.planning.requests[0].plan.items[0].result = { revision: 1, adoption: 'fake' }),
      (data: typeof original) => (data.planning.requests[0].plan.items[0].approved = true),
    ]) {
      const bad = structuredClone(original);
      alter(bad);
      expect(await projects.open(new File([JSON.stringify(bad)], 'invalid.json'), agree)).toBe(
        false,
      );
      expect(store.requests()[0]!.id).toBe(entry.id);
      expect(store.models.activeId()).toBe(1);
    }
  });

  it('rejects cyclic dependencies and blocks a dependent handoff', () => {
    const request = planned();
    const a = request.plan!.items[0]!,
      b = item();
    b.dependencies.push(a.id);
    request.plan!.items.push(b);
    expect(handoffBlocker({ ...request, status: 'In semantic design' }, b)).toMatch(/dependency/i);
    a.dependencies.push(b.id);
    expect(() => validateDependencies([a, b])).toThrow(/cycle/);
    expect(() =>
      validatePlanning(
        { version: '0.1', projectId: projects.project()!.metadata.id, requests: [request] },
        projects.project()!.metadata.id,
        store.models.session(),
      ),
    ).toThrow();
  });

  it('creates a draft and plan through rendered lifecycle controls without a working revision change', async () => {
    const fixture = TestBed.createComponent(BusinessRequests);
    const page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const click = (label: string) => {
      const control = [...page.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === label,
      )!;
      expect(control.disabled, label).toBe(false);
      control.click();
      fixture.detectChanges();
    };
    click('New Business Request');
    const inputs = page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      '.detail input:not([type=checkbox]), .detail textarea',
    );
    for (const [index, value] of [
      'Audit recovery',
      'Record recoveries.',
      'An independent audit.',
    ].entries()) {
      inputs[index]!.value = value;
      inputs[index]!.dispatchEvent(new Event('input', { bubbles: true }));
    }
    fixture.detectChanges();
    click('Save Request');
    expect(store.requests()[0]!.features).toEqual(['F-77']);
    expect(store.requests()[0]!.status).toBe('Draft');
    click('Change Status');
    click('Prepare Change Plan');
    expect(store.requests()[0]!.plan?.revision).toBe(1);
    const selected = Array.from(page.querySelectorAll<HTMLInputElement>('.choices input')).find(
      (input) => input.parentElement?.textContent?.includes('RULE-77'),
    )!;
    selected.click();
    fixture.detectChanges();
    expect(page.textContent).toContain('Exclude sensitive recovery data.');
    expect(page.textContent).toContain('V-9');
    expect(store.models.history()).toHaveLength(1);
  });
});
