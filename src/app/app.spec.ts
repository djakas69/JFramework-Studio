import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { ModelStore } from './core/model/model-store';
import { AnalysisStore } from './core/analysis/analysis-store';
import { EvidencePackageStore } from './core/evidence-package/evidence-package-store';
import { AdoptionStore } from './core/ai-workspace/adoption/adoption-store';
import { version } from '../../package.json';

describe('JFramework Studio', () => {
  let fixture: ComponentFixture<App>;
  let router: Router;
  let page: HTMLElement;

  function setCompactViewport(matches: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  }

  function navigationFinished(): Promise<NavigationEnd> {
    return firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
  }

  async function initialize(): Promise<void> {
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    fixture.detectChanges();
    const navigation = navigationFinished();
    router.initialNavigation();
    await navigation;
    await fixture.whenStable();
  }

  beforeEach(() => {
    setCompactViewport(false);
    TestBed.configureTestingModule({ imports: [App], providers: appConfig.providers });
    router = TestBed.inject(Router);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('initializes the application shell', async () => {
    await initialize();
    expect(fixture.componentInstance).toBeInstanceOf(App);
    expect(page.querySelector('header')).not.toBeNull();
    expect(page.querySelector('main')).not.toBeNull();
    expect(page.querySelector('footer')).not.toBeNull();
    expect(page.querySelectorAll('nav a')).toHaveLength(14);
    expect(page.querySelector('nav a[href="/visual-system-explorer"]')?.textContent).toContain(
      'Visual System Explorer',
    );
  });

  it('opens Home by default and marks it as the current page', async () => {
    await initialize();
    expect(router.url).toBe('/');
    expect(page.querySelector('main h1')?.textContent).toBe('JFramework Studio');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('Home');
  });

  it('displays the package version in the shared footer across workspaces', async () => {
    await initialize();
    expect(page.querySelector('footer strong')?.textContent).toBe(
      `JFramework Studio · v${version}`,
    );
    await router.navigateByUrl('/ai-workspace/adoption');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toContain('Model Adoption');
    expect(page.querySelector('footer strong')?.textContent).toBe(
      `JFramework Studio · v${version}`,
    );
  });

  it('validates the original FEAT-001 bytes and navigates its adopted relationships without changing the revision', async () => {
    vi.stubGlobal('crypto', webcrypto);
    await initialize();
    const adoption = TestBed.inject(AdoptionStore);
    const reviewName = 'FEAT-001.model-reconciliation-review.v0.1.json';
    const review = readFileSync('MVP/13/' + reviewName, 'utf8');
    const candidate = readFileSync('MVP/13/FEAT-001.reconciled-candidate-model.json', 'utf8');
    expect(Buffer.byteLength(review)).toBe(343238);
    expect(createHash('sha256').update(review).digest('hex')).toBe(
      'e2dbe486f62d4d5001447b9406b68a436e15eba2e68ddecaf7841b45ce384677',
    );
    expect(Buffer.byteLength(candidate)).toBe(26425);
    expect(createHash('sha256').update(candidate).digest('hex')).toBe(
      '7ebd0128ce412154f023b70a822d8f5cdc484fdb70fa963693d65af9cfaf7467',
    );
    const altered = review.replace(/("originalResponse": \{)(\r?\n)/, '$1 $2');
    expect(altered).not.toBe(review);
    expect(await adoption.importFile(new File([altered], reviewName))).toBe(false);
    expect(adoption.input()).toMatchObject({
      kind: 'failed',
      message: expect.stringMatching(/original.*bytes|checksum/i),
    });
    expect(await adoption.importFile(new File([review], reviewName))).toBe(true);
    expect(await adoption.prepare()).toBe(true);
    adoption.acknowledgeIssues(true);
    adoption.authorizeAdoption(true);
    expect(adoption.adopt()).toBe(true);
    const record = adoption.models.activeAdoption();
    expect(record?.resulting.revisionId).toBe(1);

    await router.navigateByUrl('/dependencies');
    await fixture.whenStable();
    const input = page.querySelector<HTMLInputElement>('main input[type=search]')!;
    input.value = 'TEST-005';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const outgoing = page.querySelector('[aria-labelledby="outgoing-title"]')!;
    expect(outgoing.textContent).toContain('BR-002');
    expect(outgoing.textContent).toMatch(/DI-001\s*· revision 13/);

    const navigate = async (target: string) => {
      const finished = navigationFinished();
      const link = [...page.querySelectorAll<HTMLAnchorElement>('main nav a')].find(
        (item) => item.pathname === target,
      )!;
      link.click();
      await finished;
      await fixture.whenStable();
    };
    const graphButton = (text: string) =>
      [...page.querySelectorAll<HTMLButtonElement>('.graph-list button')].find((button) =>
        button.textContent.trim().startsWith(text),
      )!;
    await navigate('/dependencies/graph');
    expect(page.querySelector('#graph-title')?.textContent).toBe('TEST-005');
    page.querySelector<HTMLDetailsElement>('.graph-list')!.open = true;
    for (const [id, label] of [
      ['BR-002', 'Business rule'],
      ['DI-001', 'Developer decision'],
    ]) {
      graphButton('TEST-005 → ' + id).click();
      await fixture.whenStable();
      const details = page.querySelector('[aria-labelledby="selection-title"]')!;
      expect(details.textContent).toContain(id);
      if (id === 'DI-001') expect(details.textContent).toContain('revision 13');
      graphButton(id).click();
      await fixture.whenStable();
      expect(details.textContent).toContain(label);
    }

    graphButton('BR-002').click();
    await fixture.whenStable();
    await navigate('/dependencies/impact');
    const select = [...page.querySelectorAll<HTMLSelectElement>('main select')].find((item) =>
      item.querySelector('option[value="remove"]'),
    )!;
    select.value = 'remove';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('main button[type=submit]')!.click();
    await fixture.whenStable();
    const verification = [...page.querySelectorAll<HTMLButtonElement>('main button')].find(
      (button) => button.textContent.trim() === 'Verification',
    )!;
    verification.click();
    await fixture.whenStable();
    const results = page.querySelector('[aria-labelledby="results-title"]')!;
    expect(results.textContent).toContain('TEST-005');
    expect(results.textContent).toContain('TEST-006');
    expect(results.textContent).toContain('No recognized verified outcome');
    expect(adoption.models.activeAdoption()).toBe(record);
    expect(adoption.models.model()?.text).toBe(candidate);
    expect(adoption.prepareExport()).toBe(true);
    expect(adoption.approvedDownloads()).toBeNull();
    adoption.approveExport(true);
    expect(await adoption.approvedDownloads()!.model.blob.text()).toBe(candidate);
  });

  it('collapses, expands and navigates through the sidebar', async () => {
    await initialize();
    const toggle = page.querySelector<HTMLButtonElement>('header button')!;
    const sidebar = page.querySelector<HTMLElement>('studio-sidebar')!;

    toggle.click();
    await fixture.whenStable();
    expect(sidebar.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(sidebar.hidden).toBe(false);

    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('nav a[href="/analysis"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(router.url).toBe('/analysis');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('Analysis');
  });

  it('opens the compact navigation on demand and closes it after a selection', async () => {
    setCompactViewport(true);
    await initialize();
    const sidebar = page.querySelector<HTMLElement>('studio-sidebar')!;
    expect(sidebar.hidden).toBe(true);

    page.querySelector<HTMLButtonElement>('header button')!.click();
    await fixture.whenStable();
    expect(sidebar.hidden).toBe(false);

    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('nav a[href="/projects"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(sidebar.hidden).toBe(true);
    expect(document.activeElement).toBe(page.querySelector('main'));
  });

  it.each([
    ['/validation', 'Validation'],
    ['/verification', 'Verification'],
  ])('renders the %s placeholder', async (path, title) => {
    await initialize();
    await router.navigateByUrl(path);
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe(title);
    expect(page.querySelector('main')?.textContent).toContain('Planned functionality');
  });

  it('renders the Project Workspace in the Projects route', async () => {
    await initialize();
    await router.navigateByUrl('/projects');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Project Workspace');
    expect(page.querySelector('main')?.textContent).toContain('No project open');
  });

  it('explains in Revision History how to preserve revisions in a project package', async () => {
    await initialize();
    await router.navigateByUrl('/history');
    await fixture.whenStable();
    const description = page.querySelector('studio-revision-history header p');
    expect(description?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Studio revisions for the open model. Revision history is held in memory during the current session and can be preserved by saving a project package.',
    );
  });

  it('opens the AI Workspace from the shared navigation', async () => {
    await initialize();
    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('nav a[href="/ai-workspace"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('AI Workspace');
    expect(page.querySelector('main input[type=file]')).not.toBeNull();
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('AI Workspace');
    expect(
      [...page.querySelectorAll('main nav button')].map((item) => item.textContent?.trim()),
    ).toEqual(['Input', 'Generation Configuration', 'Request Preview', 'Review and Export']);
    const reviewNavigation = navigationFinished();
    page.querySelector<HTMLAnchorElement>('main a[href="/ai-workspace/candidate-review"]')!.click();
    await reviewNavigation;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Model Candidate Review');
    expect(page.querySelector('studio-sidebar [aria-current="page"]')?.textContent).toContain(
      'AI Workspace',
    );
  });

  it('opens Model Reconciliation Workspace under AI Workspace', async () => {
    await initialize();
    await router.navigateByUrl('/ai-workspace');
    await fixture.whenStable();
    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('main a[href="/ai-workspace/reconciliation"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Model Reconciliation Workspace');
    expect(
      [...page.querySelectorAll('main nav button')].map((item) => item.textContent?.trim()),
    ).toEqual([
      'Input',
      'Overview',
      'Approved Intent',
      'Reconciliation Scope',
      'Unresolved Issues',
      'Request Preview',
      'Review and Export',
    ]);
    expect(page.querySelector('studio-sidebar [aria-current="page"]')?.textContent).toContain(
      'AI Workspace',
    );
  });

  it('opens reconciliation review and shows an explicit empty import state', async () => {
    await initialize();
    await router.navigateByUrl('/ai-workspace');
    await fixture.whenStable();
    const finished = navigationFinished();
    page
      .querySelector<HTMLAnchorElement>('main a[href="/ai-workspace/reconciliation-review"]')!
      .click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Model Reconciliation Review');
    expect(page.querySelectorAll('main studio-artifact-input input[hidden]')).toHaveLength(2);
    expect(page.querySelector('main studio-artifact-input')?.textContent).toContain(
      'No artifact loaded',
    );
    expect(page.querySelector('studio-sidebar [aria-current="page"]')?.textContent).toContain(
      'AI Workspace',
    );
  });

  it('opens Developer Intent Workspace from the shared navigation', async () => {
    await initialize();
    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('nav a[href="/developer-intent"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Developer Intent Workspace');
    expect(
      [...page.querySelectorAll('main nav button')].map((item) => item.textContent?.trim()),
    ).toEqual([
      'Input',
      'Overview',
      'Open Questions',
      'Decisions',
      'Constraints',
      'Review and Export',
    ]);
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain(
      'Developer Intent',
    );
  });

  it('opens the Model Explorer from the shared navigation', async () => {
    await initialize();
    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('nav a[href="/model-explorer"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Model Explorer');
    expect(page.querySelector('main')?.textContent).toContain('No model open');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain(
      'Model Explorer',
    );
  });

  it('opens declared evidence at its verified lines and searches the separately loaded report', async () => {
    vi.stubGlobal('crypto', webcrypto);
    await initialize();
    const report = '<img src=x>\r\n  Evidence [sample]\nThird line';
    const checksum = createHash('sha256').update(report).digest('hex');
    const model = JSON.stringify({
      metadata: { baseline: { id: 'baseline', filename: 'report.txt', sha256: checksum } },
      records: [{ evidence: { artifact: 'baseline', lines: [2, 3] } }],
    });
    await TestBed.inject(ModelStore).importFile(new File([model], 'synthetic.json'));
    await TestBed.inject(AnalysisStore).importFile(new File([report], 'report.txt'));
    await router.navigateByUrl('/model-explorer');
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('#tab-explorer')!.click();
    await fixture.whenStable();
    const link = page.querySelector<HTMLAnchorElement>('studio-model-evidence-links a')!;
    expect(link.textContent).toContain('Open evidence range');
    const finished = navigationFinished();
    link.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Analysis Explorer');
    expect(page.querySelector('.tabs [aria-pressed=true]')?.textContent?.trim()).toBe('Evidence');
    expect(
      Array.from(page.querySelectorAll('.raw-line.selected code'), (node) => node.textContent),
    ).toEqual(['  Evidence [sample]', 'Third line']);

    const query = page.querySelector<HTMLInputElement>('form input[type=search]')!;
    query.value = '[SAMPLE]';
    query.dispatchEvent(new Event('input'));
    query.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('.hits button')!.click();
    await fixture.whenStable();
    expect(page.querySelector('.raw-line.selected mark')?.textContent).toBe('[sample]');
    expect(page.querySelector('.raw-line.selected code')?.textContent).toBe('  Evidence [sample]');
    expect(page.querySelectorAll('.raw-line.selected')).toHaveLength(1);
    expect(page.querySelector('.raw-pane img')).toBeNull();
    expect(TestBed.inject(ModelStore).model()?.text).toBe(model);
  });

  it('opens Reference Explorer under Dependencies with an import link', async () => {
    await initialize();
    await router.navigateByUrl('/dependencies');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Reference Explorer');
    expect(page.querySelector('main')?.textContent).toContain('No model open');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('Dependencies');
  });

  it('captures report evidence and reviews the package without a model', async () => {
    vi.stubGlobal('crypto', webcrypto);
    await initialize();
    await TestBed.inject(AnalysisStore).importFile(
      new File(
        [
          'Solution: Demo\nProjects: 1\nProject: Demo\n  Namespace: Sample\n    Class: Scope\n      Method: Run\n',
        ],
        'synthetic.txt',
      ),
    );
    await router.navigateByUrl('/analysis');
    await fixture.whenStable();
    const button = (label: string) =>
      Array.from(page.querySelectorAll<HTMLButtonElement>('main button')).find(
        (item) => item.textContent?.trim() === label,
      )!;
    button('Structure').click();
    await fixture.whenStable();
    const filter = page.querySelector<HTMLInputElement>('.panel input[type=search]')!;
    filter.value = 'Method: Run';
    filter.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    page
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Add to Evidence Package: Method: Run"]',
      )!
      .click();
    await fixture.whenStable();
    const packages = TestBed.inject(EvidencePackageStore);
    expect(packages.selections()[0]).toMatchObject({ label: 'Method: Run', category: 'Method' });
    const navigation = navigationFinished();
    page.querySelector<HTMLAnchorElement>('a[href="/analysis/evidence-package"]')!.click();
    await navigation;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Feature Evidence Package');
    expect(page.querySelector('studio-sidebar [aria-current=page]')?.textContent).toContain(
      'Analysis',
    );
    expect(TestBed.inject(ModelStore).model()).toBeNull();
    packages.setField('identifier', 'synthetic');
    packages.setField('name', 'Synthetic feature');
    packages.setField('objective', 'Review the model-free workflow');
    button('Evidence Selection').click();
    await fixture.whenStable();
    const reason = page.querySelector<HTMLTextAreaElement>('.entry-card textarea')!;
    reason.value = 'Review the original method declaration';
    reason.dispatchEvent(new Event('input'));
    button('Review and Export').click();
    await fixture.whenStable();
    button('Prepare export preview').click();
    await vi.waitFor(() => expect(packages.preview()).not.toBeNull());
    await fixture.whenStable();
    expect(button('Export evidence package').disabled).toBe(true);
    page.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click();
    await fixture.whenStable();
    expect(button('Export evidence package').disabled).toBe(false);
  });

  it('opens working revision History and links to the controlled editor', async () => {
    await initialize();
    const store = TestBed.inject(ModelStore);
    await store.importFile(
      new File(['{"developerIntent":{"proposals":[{"id":"SYN"}]}}'], 'history.json'),
    );
    await router.navigateByUrl('/history');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('History');
    expect(page.querySelector('main article')?.textContent).toContain('Original imported snapshot');
    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('main a[href="/model-explorer/edit"]')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Controlled Model Editing');
    expect(page.querySelector('studio-sidebar [aria-current=page]')?.textContent).toContain(
      'Model Explorer',
    );
  });

  it('synchronizes exact, covered and partially covered evidence controls across views', async () => {
    vi.stubGlobal('crypto', webcrypto);
    await initialize();
    await TestBed.inject(AnalysisStore).importFile(
      new File(
        [
          'Solution: Demo\nProjects: 1\nProject: Demo\n  Namespace: Sample\n    Class: Scope\n      Method: Run\n        Detail\n      Method: Follow\n        Detail\n    Class: Other\n',
        ],
        'synthetic.txt',
      ),
    );
    const packages = TestBed.inject(EvidencePackageStore);
    await router.navigateByUrl('/analysis');
    await fixture.whenStable();

    async function click(target: Element | null | undefined) {
      expect(target).toBeInstanceOf(HTMLElement);
      (target as HTMLElement).click();
      await fixture.whenStable();
    }

    const tab = (label: string) =>
      Array.from(page.querySelectorAll('main .tabs button')).find(
        (button) => button.textContent?.trim() === label,
      );
    const row = (label: string) =>
      Array.from(page.querySelectorAll('.outline li')).find(
        (item) => item.querySelector('.outline-target strong')?.textContent?.trim() === label,
      );
    const action = (container: ParentNode, label: string) =>
      Array.from(container.querySelectorAll('studio-evidence-range-actions button')).find(
        (item) => item.textContent?.trim() === label,
      );
    function searchStructure() {
      const filter = page.querySelector<HTMLInputElement>('.panel input[type=search]')!;
      filter.value = 'Method: Run';
      filter.dispatchEvent(new Event('input'));
      return fixture.whenStable();
    }

    await click(tab('Structure'));
    await searchStructure();
    await click(action(row('Class: Scope')!, 'Add to package'));
    expect(row('Class: Scope')?.textContent).toContain('Added · E-001');
    expect(row('Method: Run')?.textContent).toContain('Covered by E-001');

    await click(row('Method: Run')?.querySelector('.outline-target'));
    const rangeActions = () => page.querySelector('.actions > studio-evidence-range-actions')!;
    expect(rangeActions().textContent).toContain('Covered by E-001');
    const form = page.querySelector<HTMLFormElement>('form.controls')!;
    const [start, end] = form.querySelectorAll('input');
    start!.value = '9';
    end!.value = '10';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(rangeActions().textContent).toContain('Partially covered');
    await click(rangeActions().querySelector('button'));
    expect(rangeActions().textContent).toContain('Added · E-002');

    await click(tab('Structure'));
    await click(row('Method: Run')?.querySelector('.outline-target'));
    await click(rangeActions().querySelector('button'));
    expect(rangeActions().textContent).toContain('Added · E-003');
    packages.editSelection('E-003', { reason: 'Review the method separately' });
    await click(tab('Structure'));
    expect(row('Method: Run')?.textContent).toContain('Added · E-003');
    await click(action(row('Class: Scope')!, 'Remove from package'));
    expect(row('Class: Scope')?.textContent).toContain('Partially covered');
    expect(packages.selections().map((item) => item.id)).toEqual(['E-002', 'E-003']);
    expect(packages.selections()[1]?.reason).toBe('Review the method separately');

    await click(row('Method: Run')?.querySelector('.outline-target'));
    expect(rangeActions().textContent).toContain('Added · E-003');
    await click(rangeActions().querySelector('button'));
    expect(rangeActions().textContent).toContain('Add to Evidence Package');
    expect(packages.selections().map((item) => item.id)).toEqual(['E-002']);
    await click(tab('Structure'));
    expect(row('Method: Run')?.textContent).not.toContain('Added');
    expect(action(row('Method: Run')!, 'Add to package')).toBeDefined();

    await click(page.querySelector('.package-nav a'));
    await click(tab('Evidence Selection'));
    await click(
      Array.from(page.querySelectorAll('.entry-card button')).find(
        (item) => item.textContent?.trim() === 'Remove selection',
      ),
    );
    await click(page.querySelector('main a[href="/analysis"]'));
    await click(tab('Evidence'));
    expect(rangeActions().textContent).toContain('Add to Evidence Package');
    expect(packages.selections()).toEqual([]);
  });

  it('navigates to a resolved target and opens its exact occurrence in Model Explorer', async () => {
    await initialize();
    await TestBed.inject(ModelStore).importFile(
      new File(
        [
          '{"userInterfaceModel":{"actions":[{"id":"ACT","name":"Example action","workflow":"FLOW"}]},"behaviourModel":{"workflows":[{"id":"EARLIER"}]},"behaviourModel":{"workflows":[{"id":"FLOW","name":"Example flow"}]}}',
        ],
        'synthetic.json',
      ),
    );
    await router.navigateByUrl('/dependencies');
    await fixture.whenStable();
    const search = page.querySelector<HTMLInputElement>('.filters input')!;
    search.value = 'ACT';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(page.querySelectorAll('.elements button')).toHaveLength(1);
    expect(page.querySelector('.selected-title')?.textContent).toBe('Example action');
    const outgoing = page.querySelector('[aria-labelledby="outgoing-title"]')!;
    outgoing.querySelector('button')!.click();
    await fixture.whenStable();
    expect(page.querySelector('.selected-title')?.textContent).toBe('Example flow');
    expect(page.querySelector('[aria-labelledby="incoming-title"]')?.textContent).toContain(
      'Example action',
    );

    const finished = navigationFinished();
    page.querySelector<HTMLAnchorElement>('.detail-pane a.action')!.click();
    await finished;
    await fixture.whenStable();
    expect(page.querySelector('#tab-explorer')?.getAttribute('aria-selected')).toBe('true');
    expect(page.querySelector('.tree-row .node.selected')?.textContent).toContain(
      'Example flow · FLOW',
    );
    expect(page.querySelector('.detail-pane code')?.textContent).toBe(
      '$["behaviourModel"]["workflows"][0]',
    );
  });

  it('renders all seven fundamental principles and the highlighted statement', async () => {
    await initialize();
    const section = page.querySelector('[aria-labelledby="principles-title"]')!;
    const displayed = Array.from(section.querySelectorAll('li'), (item) =>
      item.textContent?.trim(),
    );
    expect(displayed).toEqual([
      'Language Independence',
      'Progressive Abstraction',
      'Traceability',
      'Separation of Facts, Interpretation and Intent',
      'Functional Verifiability',
      'JFramework Model as the Primary Source of Information',
      'Source Integration Independence',
    ]);
    const statement = section.querySelector('blockquote')?.textContent;
    expect(statement).toContain('Analysis tools establish facts.');
    expect(statement).toContain('AI interprets their meaning.');
    expect(statement).toContain('Developers define intent.');
    expect(statement).toContain('JFramework connects all three.');
  });

  it('navigates graph selections between both explorers while preserving the original model', async () => {
    await initialize();
    const text =
      '{"developerIntent":{"proposals":[{"id":"A","relatedIntent":"B","exceptionTo":"B"},{"id":"B","name":"Target"}]}}';
    const store = TestBed.inject(ModelStore);
    await store.importFile(new File([text], 'graph-test.json'));
    await router.navigateByUrl('/dependencies');
    await fixture.whenStable();

    async function follow(selector: string): Promise<void> {
      const finished = navigationFinished();
      page.querySelector<HTMLAnchorElement>(selector)!.click();
      await finished;
      await fixture.whenStable();
    }

    await follow('studio-dependency-views a[href^="/dependencies/graph"]');
    expect(page.querySelector('main h1')?.textContent).toBe('Dependency Graph');
    expect(page.querySelector('studio-sidebar [aria-current="page"]')?.textContent).toContain(
      'Dependencies',
    );
    expect(page.querySelectorAll('.graph-list [aria-current=true]')).toHaveLength(1);
    const edges = Array.from(page.querySelectorAll<HTMLButtonElement>('.graph-list button')).filter(
      (button) => button.textContent?.includes('→'),
    );
    expect(edges).toHaveLength(2);
    edges.find((button) => button.textContent?.includes('exceptionTo'))!.click();
    await fixture.whenStable();
    expect(page.querySelector('#selection-title')?.textContent).toBe('Reference details');
    expect(page.querySelector('.details')?.textContent).toContain(
      '$["developerIntent"]["proposals"][0]["exceptionTo"]',
    );
    const target = Array.from(page.querySelectorAll<HTMLButtonElement>('.graph-list button')).find(
      (button) => button.textContent?.includes('B · Target'),
    )!;
    target.click();
    await fixture.whenStable();
    expect(page.querySelector('#selection-title')?.textContent).toBe('Element details');
    await follow('.details a[href^="/model-explorer"]');
    expect(page.querySelector('.node.selected')?.textContent).toContain('Target · B');
    await follow('.dependency-links a[href^="/dependencies?"]');
    expect(page.querySelector('.selected-title')?.textContent).toBe('Target');
    expect(store.model()?.text).toBe(text);
  });

  it('requires focus on direct graph entry and clears it on replacement or close', async () => {
    await initialize();
    const store = TestBed.inject(ModelStore);
    const text = '{"developerIntent":{"proposals":[{"id":"SYN"}]}}';
    await store.importFile(new File([text], 'first.json'));
    await router.navigateByUrl('/dependencies/graph');
    await fixture.whenStable();
    expect(page.querySelector('main')?.textContent).toContain('Choose a focus element');
    const focus = page.querySelector<HTMLSelectElement>('.focus-controls select')!;
    focus.selectedIndex = 1;
    focus.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(page.querySelector('#graph-title')?.textContent).toBe('SYN');
    await store.importFile(new File([text.replace('SYN', 'NEW')], 'second.json'));
    await fixture.whenStable();
    expect(page.querySelector('main')?.textContent).toContain('Choose a focus element');
    expect(page.querySelector('#graph-title')).toBeNull();
    store.close();
    await fixture.whenStable();
    expect(page.querySelector('main')?.textContent).toContain('No model open');
  });

  it('creates, inspects, resets and invalidates a transient impact proposal', async () => {
    await initialize();
    const store = TestBed.inject(ModelStore);
    const text =
      '{"developerIntent":{"proposals":[{"id":"SYN-A","name":"Example","relatedIntent":"SYN-B"},{"id":"SYN-B"}]}}';
    await store.importFile(new File([text], 'impact-test.json'));
    await router.navigateByUrl('/dependencies/impact');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Change Impact Analysis');
    expect(page.querySelector('studio-sidebar [aria-current="page"]')?.textContent).toContain(
      'Dependencies',
    );

    async function choose(label: string, value: string | number): Promise<void> {
      const field = Array.from(page.querySelectorAll('label')).find((item) =>
        item.textContent?.trim().startsWith(label),
      )!;
      const select = field.querySelector('select')!;
      if (typeof value === 'number') select.selectedIndex = value;
      else select.value = value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    }

    await choose('Model element', 2);
    await choose('Change type', 'rename');
    const input = page.querySelector<HTMLInputElement>('.proposal input[type=text]')!;
    input.value = 'SYN-C';
    input.dispatchEvent(new Event('input'));
    const form = page.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(page.querySelector('.counts dd')?.textContent).toBe('1');
    expect(page.querySelector('.results')?.textContent).toContain('Resolved → Unresolved');
    expect(store.model()?.text).toBe(text);

    Array.from(page.querySelectorAll<HTMLButtonElement>('.tabs button'))
      .find((button) => button.textContent?.trim() === 'Impact Graph')!
      .click();
    await fixture.whenStable();
    expect(page.querySelector('studio-dependency-canvas')).not.toBeNull();
    expect(page.querySelector('.legend')?.textContent).toContain('Integrity finding');

    Array.from(form.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Reset Proposal')!
      .click();
    await fixture.whenStable();
    expect(page.querySelector('#results-title')).toBeNull();
    const selected = form.querySelector('select')!;
    expect(selected.value).toBe('');

    await choose('Model element', 1);
    await choose('Change type', 'remove');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(page.querySelector('#results-title')).not.toBeNull();
    await store.importFile(new File([text.replace('Example', 'Replacement')], 'replacement.json'));
    await fixture.whenStable();
    expect(page.querySelector('#results-title')).toBeNull();
    expect(form.querySelector('select')?.value).toBe('');
    store.close();
    await fixture.whenStable();
    expect(page.querySelector('main')?.textContent).toContain('No model open');
  });

  it('renders the migration technologies, results and proof-of-concept status', async () => {
    await initialize();
    const section = page.querySelector('[aria-labelledby="poc-title"]')!;
    expect(section.querySelector('h2')?.textContent).toBe('Migration PoC 01 — WpfAlbasBook Login');
    const stacks = Array.from(section.querySelectorAll('.stack li'), (item) => item.textContent);
    expect(stacks).toEqual([
      'C#',
      'WPF / XAML',
      '.NET 6',
      'Desktop application',
      'Java',
      'Angular',
      'Java 21',
      'Web application',
    ]);
    expect(section.querySelectorAll('.verified li')).toHaveLength(5);
    expect(section.textContent).toContain('15 automated backend tests passed.');
    expect(section.textContent).toContain(
      'Successful authentication against the real external API verified.',
    );
    expect(section.textContent).toContain(
      'Further validation on more complex applications is required.',
    );
  });
});
