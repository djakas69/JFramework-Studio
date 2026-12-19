import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { rawValue, valueLabel } from '../../core/model/json-model';
import { ModelStore } from '../../core/model/model-store';
import {
  readableFileSize,
  readableStatus,
  technologyLabels,
} from '../../core/model/model-presentation';
import { modelStatistics } from './model-inspection';
import { ModelTree } from './model-tree';

const views = [
  { id: 'overview', label: 'Overview' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'raw', label: 'Raw JSON' },
] as const;

type View = (typeof views)[number]['id'];

@Component({
  selector: 'studio-model-explorer',
  imports: [ModelTree],
  templateUrl: './model-explorer.html',
  styleUrl: './model-explorer.scss',
})
export class ModelExplorer {
  protected readonly store = inject(ModelStore);
  private readonly params = inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap;
  private readonly linkedRevision = this.params?.get('revision');
  private readonly linkedOffset = this.params?.get('node');
  protected readonly views = views;
  protected readonly linkedNode = computed(() =>
    this.store.model() &&
    this.linkedRevision === String(this.store.revision()) &&
    this.linkedOffset &&
    /^\d+$/.test(this.linkedOffset)
      ? Number(this.linkedOffset)
      : null,
  );
  protected readonly view = signal<View>(this.linkedNode() === null ? 'overview' : 'explorer');
  protected readonly copyStatus = signal('');
  protected readonly displayValue = valueLabel;
  protected readonly rawValue = rawValue;
  protected readonly readableStatus = readableStatus;
  protected readonly readableSize = readableFileSize;
  protected readonly technologyLabels = technologyLabels;
  protected readonly statistics = computed(() => {
    const model = this.store.model();
    return model ? modelStatistics(model) : null;
  });

  protected async selectFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.item(0);
    input.value = '';
    if (file && (await this.store.importFile(file))) this.selectView('overview');
  }

  protected closeModel(importButton: HTMLButtonElement): void {
    this.store.close();
    this.selectView('overview');
    importButton.focus();
  }

  protected selectView(view: View): void {
    this.view.set(view);
    this.copyStatus.set('');
  }

  protected switchTab(event: KeyboardEvent, index: number, list: HTMLElement): void {
    const last = views.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = index === 0 ? last : index - 1;
        break;
      case 'ArrowRight':
        next = index === last ? 0 : index + 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.selectView(views[next]!.id);
    list.querySelectorAll('button')[next]?.focus();
  }

  protected async copyJson(): Promise<void> {
    const model = this.store.model();
    if (!model) return;
    let message: string;
    try {
      await navigator.clipboard.writeText(model.text);
      message = 'JSON copied to clipboard.';
    } catch {
      message = 'Clipboard unavailable. Select and copy the JSON text directly.';
    }
    if (this.store.model() === model && this.view() === 'raw') this.copyStatus.set(message);
  }
}
