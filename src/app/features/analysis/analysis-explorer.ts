import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  evidenceLocator,
  evidenceText,
  lineText,
  validRange,
  type EvidenceRange,
} from '../../core/analysis/analysis-document';
import { searchAnalysis, searchLimit, type AnalysisHit } from '../../core/analysis/analysis-search';
import { AnalysisStore } from '../../core/analysis/analysis-store';
import { baselineMessages, verifyBaseline } from '../../core/analysis/baseline-evidence';
import { EvidencePackageStore } from '../../core/evidence-package/evidence-package-store';
import { ModelStore } from '../../core/model/model-store';
import { readableFileSize } from '../../core/model/model-presentation';
import { EvidenceRangeActions } from './evidence-range-actions';

const views = ['Overview', 'Structure', 'Evidence', 'Raw Analysis'] as const;
const windowSize = 120;

@Component({
  selector: 'studio-analysis-explorer',
  imports: [RouterLink, EvidenceRangeActions],
  templateUrl: './analysis-explorer.html',
  styleUrl: './analysis-explorer.scss',
})
export class AnalysisExplorer {
  protected readonly store = inject(AnalysisStore);
  protected readonly evidencePackage = inject(EvidencePackageStore);
  private readonly models = inject(ModelStore);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly rawPane = viewChild<ElementRef<HTMLElement>>('rawPane');
  private searchRequest = 0;
  protected readonly views = views;
  protected readonly size = readableFileSize;
  protected readonly baselineLabels = baselineMessages;
  protected readonly baseline = computed(() =>
    verifyBaseline(this.models.model(), this.store.document()),
  );
  protected readonly linkedRange = computed(() => {
    const document = this.store.document();
    if (!document || this.params.get('artifactRevision') !== String(this.store.revision()))
      return null;
    const range = { start: Number(this.params.get('start')), end: Number(this.params.get('end')) };
    return validRange(range, document.lineStarts.length) ? range : null;
  });
  protected readonly view = linkedSignal<(typeof views)[number]>(() =>
    this.linkedRange() ? 'Evidence' : 'Overview',
  );
  protected readonly range = linkedSignal<EvidenceRange>(
    () => this.linkedRange() ?? { start: 1, end: 1 },
  );
  protected readonly firstLine = linkedSignal(() => Math.max(1, this.rangeFromLink() - 3));
  protected readonly error = signal('');
  protected readonly copyStatus = signal('');
  protected readonly captureMessage = signal('');
  protected readonly outlineQuery = signal('');
  protected readonly outlineLimit = signal(200);
  protected readonly expanded = linkedSignal<ReadonlySet<number>>(() => {
    this.store.revision();
    return new Set();
  });
  protected readonly query = signal('');
  protected readonly caseSensitive = signal(false);
  protected readonly search = linkedSignal<{ hits: AnalysisHit[]; truncated: boolean } | null>(
    () => {
      this.store.revision();
      return null;
    },
  );
  protected readonly searching = linkedSignal(() => {
    this.store.revision();
    return false;
  });
  protected readonly resultLimit = searchLimit;
  protected readonly metricRows = computed(() => {
    const totals = new Map<string, number>();
    for (const section of this.store.document()?.sections ?? [])
      totals.set(section.kind, (totals.get(section.kind) ?? 0) + 1);
    return [...totals].sort(([a], [b]) => a.localeCompare(b));
  });
  private readonly headingKinds = computed(
    () => new Map(this.store.document()?.sections.map((section) => [section.start, section.kind])),
  );
  protected readonly outline = computed(() => {
    const sections = this.store.document()?.sections ?? [];
    const query = this.outlineQuery().trim().toLowerCase();
    const matches = new Set<number>();
    if (query) {
      sections.forEach((section, index) => {
        if (
          !section.heading.toLowerCase().includes(query) &&
          !section.kind.toLowerCase().includes(query)
        )
          return;
        let current: number | null = index;
        while (current !== null && !matches.has(current)) {
          matches.add(current);
          current = sections[current]!.parent;
        }
      });
    }
    const visible = new Set<number>();
    const rows = [];
    for (const [index, section] of sections.entries()) {
      if (
        query
          ? !matches.has(index)
          : section.parent !== null &&
            (!visible.has(section.parent) || !this.expanded().has(section.parent))
      )
        continue;
      visible.add(index);
      rows.push({ index, section, children: sections[index + 1]?.parent === index });
    }
    return rows;
  });
  protected readonly displayedLines = computed(() => {
    const document = this.store.document();
    if (!document) return [];
    const first = this.firstLine();
    const end = Math.min(document.lineStarts.length, first + windowSize - 1);
    const hits = new Map(this.search()?.hits.map((hit) => [hit.line, hit]));
    return Array.from({ length: end - first + 1 }, (_, index) => {
      const line = first + index;
      const text = lineText(document.text, document.lineStarts, line);
      const hit = hits.get(line);
      return {
        line,
        text,
        heading: this.headingKinds().get(line),
        marked: hit && text.slice(hit.offset, hit.offset + hit.length),
        before: hit && text.slice(0, hit.offset),
        after: hit && text.slice(hit.offset + hit.length),
      };
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.searchRequest++);
  }

  private rangeFromLink(): number {
    return this.linkedRange()?.start ?? 1;
  }

  protected selectView(view: (typeof views)[number]): void {
    this.view.set(view);
    this.error.set('');
    this.copyStatus.set('');
  }

  protected async selectFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.item(0);
    input.value = '';
    if (file && (await this.store.importFile(file))) this.resetView();
  }

  protected close(): void {
    this.store.close();
    this.resetView();
  }

  private resetView(): void {
    this.searchRequest++;
    this.query.set('');
    this.outlineQuery.set('');
    this.outlineLimit.set(200);
    this.captureMessage.set('');
    this.selectView('Overview');
  }

  protected toggle(index: number): void {
    const expanded = new Set(this.expanded());
    if (expanded.has(index)) expanded.delete(index);
    else expanded.add(index);
    this.expanded.set(expanded);
  }

  protected jump(start: string, end: string, event: Event): void {
    event.preventDefault();
    this.selectRange({ start: Number(start), end: Number(end || start) });
  }

  protected selectRange(range: EvidenceRange, view?: (typeof views)[number]): void {
    const document = this.store.document();
    if (!document || !validRange(range, document.lineStarts.length)) {
      this.error.set('Enter a valid one-based line range within the artifact.');
      return;
    }
    if (view) this.selectView(view);
    this.range.set(range);
    this.error.set('');
    this.copyStatus.set('');
    this.firstLine.set(Math.max(1, range.start - 3));
    this.resetScroll();
  }

  protected page(direction: number): void {
    const count = this.store.document()?.lineStarts.length ?? 1;
    this.firstLine.update((first) => Math.min(count, Math.max(1, first + direction * windowSize)));
    this.resetScroll();
  }

  private resetScroll(): void {
    const pane = this.rawPane()?.nativeElement;
    if (pane) pane.scrollTop = 0;
  }

  protected async runSearch(event: Event): Promise<void> {
    event.preventDefault();
    const document = this.store.document();
    if (!document) return;
    const request = ++this.searchRequest;
    const revision = this.store.revision();
    const cancelled = () => this.searchRequest !== request || this.store.revision() !== revision;
    this.searching.set(true);
    this.search.set(null);
    const result = await searchAnalysis(document, this.query(), this.caseSensitive(), cancelled);
    if (!result || cancelled()) return;
    this.search.set(result);
    this.searching.set(false);
  }

  protected changeSearch(query: string, caseSensitive: boolean): void {
    this.searchRequest++;
    this.query.set(query);
    this.caseSensitive.set(caseSensitive);
    this.search.set(null);
    this.searching.set(false);
  }

  protected preview(hit: AnalysisHit): string {
    const document = this.store.document();
    if (!document) return '';
    const line = lineText(document.text, document.lineStarts, hit.line);
    const start = Math.max(0, hit.offset - 28);
    const end = Math.min(line.length, hit.offset + hit.length + 60);
    return (start ? '…' : '') + line.slice(start, end) + (end < line.length ? '…' : '');
  }

  protected async copy(kind: 'range' | 'locator'): Promise<void> {
    const document = this.store.document();
    if (!document) return;
    const range = this.range();
    const locator = evidenceLocator(document, range);
    const text =
      kind === 'range'
        ? evidenceText(document, range)
        : locator && JSON.stringify(locator, null, 2);
    if (text === null) return;
    let message: string;
    try {
      await navigator.clipboard.writeText(text);
      message = kind === 'range' ? 'Evidence range copied.' : 'Evidence locator copied.';
    } catch {
      message = 'Clipboard unavailable. You can select and copy text in the viewer.';
    }
    if (this.store.document() === document && this.range() === range) this.copyStatus.set(message);
  }
}
