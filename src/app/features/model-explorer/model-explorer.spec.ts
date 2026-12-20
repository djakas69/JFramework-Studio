import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelExplorer } from './model-explorer';
import { ModelStore } from '../../core/model/model-store';

const text =
  ' {\r\n  "metadata":{"feature":"Synthetic Example"},\r\n  "records":[{"name":"<img src=x>","id":"X-1"}]\r\n}\r\n';

describe('Model Explorer views', () => {
  let page: HTMLElement;
  let fixture: ComponentFixture<ModelExplorer>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [ModelExplorer], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(ModelExplorer);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  async function importFixture(raw = text, name = 'synthetic.json'): Promise<void> {
    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: { item: () => new File([raw], name, { type: 'application/json' }) },
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(TestBed.inject(ModelStore).status().kind).not.toBe('reading'));
    await fixture.whenStable();
  }

  async function view(id: string): Promise<void> {
    page.querySelector<HTMLButtonElement>('#tab-' + id)!.click();
    await fixture.whenStable();
  }

  it('shows the empty state, imports via the file input and surfaces failed replacements', async () => {
    expect(page.textContent).toContain('No model open');
    await importFixture();
    expect(page.querySelector('#panel-overview')?.textContent).toContain('Synthetic Example');
    expect(page.querySelector('#panel-overview')?.textContent).not.toContain('Application name');
    await importFixture('[]', 'invalid.json');
    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'synthetic.json is still open',
    );
    expect(page.querySelector('#panel-overview')?.textContent).toContain('Synthetic Example');
    const close = Array.from(page.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Close model',
    )!;
    close.click();
    await fixture.whenStable();
    expect(page.textContent).toContain('No model open');
  });

  it('expands, searches and selects a node with a path and literal value', async () => {
    await importFixture();
    await view('explorer');
    const all = (label: string) =>
      Array.from(page.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === label,
      )!;
    all('Expand all').click();
    await fixture.whenStable();
    expect(page.querySelectorAll('.tree-row')).toHaveLength(7);
    all('Collapse all').click();
    await fixture.whenStable();
    expect(page.querySelectorAll('.tree-row')).toHaveLength(1);
    const search = page.querySelector<HTMLInputElement>('#model-search')!;
    search.value = 'img src';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(page.querySelector('.search-count')?.textContent).toContain('1 match');
    page.querySelector<HTMLButtonElement>('.tree-row.match .node')!.click();
    await fixture.whenStable();
    expect(page.querySelector('.detail-pane code')?.textContent).toBe('$["records"][0]["name"]');
    expect(page.querySelector('.detail-pane pre')?.textContent).toBe('"<img src=x>"');
    expect(page.querySelector('img')).toBeNull();
  });

  it('renders statistics and exact raw text with keyboard-accessible tabs', async () => {
    await importFixture();
    await view('statistics');
    expect(page.querySelectorAll('#panel-statistics tbody tr')).toHaveLength(3);
    const statsTab = page.querySelector<HTMLButtonElement>('#tab-statistics')!;
    statsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await fixture.whenStable();
    expect(page.querySelector('#tab-raw')?.getAttribute('aria-selected')).toBe('true');
    expect(page.querySelector('.raw-json')?.textContent).toBe(text);
  });

  it('copies the original JSON with its original whitespace', async () => {
    await importFixture();
    await view('raw');
    const writeText = vi.fn().mockResolvedValue(undefined);
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      Array.from(page.querySelectorAll<HTMLButtonElement>('.raw-heading button'))
        .find((button) => button.textContent?.trim() === 'Copy JSON')!
        .click();
      await fixture.whenStable();
      expect(writeText).toHaveBeenCalledWith(text);
      expect(page.querySelector('.copy-status')?.textContent).toBe('JSON copied to clipboard.');
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('formats metadata while keeping original status and byte count accessible', async () => {
    const raw =
      '{"metadata":{"status":"pendingDeveloperReview","targetTechnology":{"frontend":"Example UI","backend":"Example API","extension":"extra"}}}' +
      ' '.repeat(2048);
    await importFixture(raw, 'presentation.json');
    expect(page.querySelector('.model-status')?.textContent).toContain('Pending Developer Review');
    expect(page.querySelector('.model-status code')?.textContent).toBe('pendingDeveloperReview');
    expect(page.querySelector('.technologies')?.textContent).toContain('Frontend Example UI');
    expect(page.querySelector('.technologies')?.textContent).toContain('Backend Example API');
    expect(page.querySelector('.technologies pre')?.textContent).toContain('"extension":"extra"');
    expect(page.querySelector('.file-title p')?.textContent).toContain('KiB');
    expect(page.querySelector('.overview-grid dd[title$=" bytes"]')?.getAttribute('title')).toBe(
      raw.length + ' bytes',
    );
  });
});
