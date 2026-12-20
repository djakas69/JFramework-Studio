import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { lineText, type EvidenceRange } from '../../../core/analysis/analysis-document';
import { AnalysisStore } from '../../../core/analysis/analysis-store';
import { EvidencePackageStore } from '../../../core/evidence-package/evidence-package-store';
import { scopeFields, scopeLists } from '../../../core/evidence-package/feature-scope';
import {
  largePackageBytes,
  packageLimitations,
} from '../../../core/evidence-package/package-export';
import { readableFileSize } from '../../../core/model/model-presentation';

const sections = ['Scope Definition', 'Evidence Selection', 'Review and Export'] as const;
const previewLines = 80;

@Component({
  selector: 'studio-feature-evidence-package',
  imports: [RouterLink],
  templateUrl: './feature-evidence-package.html',
  styleUrl: './feature-evidence-package.scss',
})
export class FeatureEvidencePackage {
  protected readonly store = inject(EvidencePackageStore);
  protected readonly analysis = inject(AnalysisStore);
  protected readonly fields = scopeFields;
  protected readonly lists = scopeLists;
  protected readonly sections = sections;
  protected readonly section = signal<(typeof sections)[number]>('Scope Definition');
  protected readonly query = signal('');
  protected readonly category = signal('');
  protected readonly visibleLimit = signal(50);
  protected readonly previewRange = signal<EvidenceRange | null>(null);
  protected readonly windowStart = signal(1);
  protected readonly status = signal('');
  protected readonly building = signal(false);
  protected readonly size = readableFileSize;
  protected readonly largeBytes = largePackageBytes;
  private readonly injector = inject(Injector);
  private readonly previewPanel = viewChild<ElementRef<HTMLElement>>('previewPanel');
  protected readonly limitations = packageLimitations;
  protected readonly categories = computed(() =>
    [
      ...new Set(this.store.selections().map((selection) => selection.category ?? 'Unclassified')),
    ].sort(),
  );
  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.categories().includes(this.category()) ? this.category() : '';
    return this.store
      .selections()
      .filter(
        (item) =>
          (!category || category === (item.category ?? 'Unclassified')) &&
          [item.id, item.label, item.reason, item.symbolId].some((value) =>
            value?.toLowerCase().includes(query),
          ),
      );
  });
  protected readonly originals = computed(() => {
    const range = this.previewRange();
    const document = this.analysis.document();
    if (!range || !document || !this.store.sourceAvailable()) return [];
    const start = this.windowStart();
    const length = Math.min(range.end - start + 1, previewLines);
    return Array.from({ length }, (_, index) => ({
      line: start + index,
      text: lineText(document.text, document.lineStarts, start + index),
    }));
  });
  protected readonly manifestText = computed(() =>
    this.store.preview() ? JSON.stringify(this.store.manifest(), null, 2) : '',
  );
  protected readonly seedText = computed(() =>
    Object.entries(this.store.seed() ?? {})
      .filter(([, value]) => value.length > 0)
      .map(([field, value]) => ({
        label: [...scopeFields, ...scopeLists].find(([key]) => key === field)?.[1] ?? field,
        value: typeof value === 'string' ? value : value.join('\n'),
      })),
  );

  protected open(section: (typeof sections)[number]): void {
    this.section.set(section);
    this.previewRange.set(null);
    this.status.set('');
  }

  protected inspect(start: number, end: number): void {
    this.previewRange.set({ start, end });
    this.windowStart.set(start);
    afterNextRender(() => this.previewPanel()?.nativeElement.focus(), { injector: this.injector });
  }

  protected page(direction: number): void {
    const range = this.previewRange();
    if (range)
      this.windowStart.update((start) =>
        Math.min(range.end, Math.max(range.start, start + direction * previewLines)),
      );
  }

  protected fillFromModel(): void {
    this.status.set(
      this.store.fillFromModel()
        ? 'Empty fields filled from the declared model values. Review them as draft scope.'
        : 'No empty fields have supported model values to copy.',
    );
  }

  protected async prepare(): Promise<void> {
    this.building.set(true);
    this.previewRange.set(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      this.status.set(
        this.store.prepare()
          ? 'Preview prepared for developer review.'
          : 'Resolve the blocking validation findings first.',
      );
    } catch {
      this.status.set('The browser could not generate the package. Try selecting smaller ranges.');
    } finally {
      this.building.set(false);
    }
  }

  protected download(): void {
    let url: string | undefined;
    const link = document.createElement('a');
    try {
      const result = this.store.exportApproved();
      if (!result) {
        this.status.set('Prepare and approve the current package before export.');
        return;
      }
      url = URL.createObjectURL(result.blob);
      link.href = url;
      link.download = result.filename;
      document.body.append(link);
      link.click();
      this.status.set('Download requested for ' + result.filename + '.');
    } catch {
      this.status.set('The browser could not start the package download.');
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }
}
