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
