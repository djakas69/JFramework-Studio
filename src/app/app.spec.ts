import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { ModelStore } from './core/model/model-store';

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
    expect(page.querySelectorAll('nav a')).toHaveLength(10);
  });

  it('opens Home by default and marks it as the current page', async () => {
    await initialize();
    expect(router.url).toBe('/');
    expect(page.querySelector('main h1')?.textContent).toBe('JFramework Studio');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('Home');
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
    ['/projects', 'Projects'],
    ['/analysis', 'Analysis'],
    ['/developer-intent', 'Developer Intent'],
    ['/validation', 'Validation'],
    ['/ai-workspace', 'AI Workspace'],
    ['/verification', 'Verification'],
    ['/history', 'History'],
  ])('renders the %s placeholder', async (path, title) => {
    await initialize();
    await router.navigateByUrl(path);
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe(title);
    expect(page.querySelector('main')?.textContent).toContain('Planned functionality');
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

  it('opens Reference Explorer under Dependencies with an import link', async () => {
    await initialize();
    await router.navigateByUrl('/dependencies');
    await fixture.whenStable();
    expect(page.querySelector('main h1')?.textContent).toBe('Reference Explorer');
    expect(page.querySelector('main')?.textContent).toContain('No model open');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toContain('Dependencies');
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
