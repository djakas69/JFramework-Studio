import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { rawValue, valueLabel } from '../../core/model/json-model';
import { ModelStore } from '../../core/model/model-store';
import { ProjectWorkspaceStore } from '../../core/project/project-workspace-store';
import { linkedModelOffset } from '../../core/model/model-link';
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
  imports: [ModelTree, RouterLink],
  templateUrl: './model-explorer.html',
  styleUrl: './model-explorer.scss',
})
export class ModelExplorer {
  protected readonly store = inject(ModelStore);
  private readonly projects = inject(ProjectWorkspaceStore);
  private readonly params = inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap;
  protected readonly views = views;
  protected readonly linkedNode = computed(() =>
    this.store.model() ? linkedModelOffset(this.params, this.store.revision(), 'node') : null,
  );
  protected readonly linkedElement = computed(() =>
    this.store.model() ? linkedModelOffset(this.params, this.store.revision(), 'element') : null,
  );
  protected readonly view = signal<View>(this.linkedNode() === null ? 'overview' : 'explorer');
  protected readonly copyStatus = signal('');
  protected readonly showImported = signal(false);
  protected readonly displayedDocument = computed(() =>
    this.showImported() ? this.store.original() : this.store.model(),
  );
  protected readonly exportStatus = signal('');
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
    if (file && this.confirmDiscard('replace') && (await this.store.importFile(file, true))) {
      this.showImported.set(false);
      this.exportStatus.set('');
      this.selectView('overview');
    }
  }

  protected closeModel(importButton: HTMLButtonElement): void {
    if (!this.confirmDiscard('close')) return;
    this.store.close(true);
    this.showImported.set(false);
    this.exportStatus.set('');
    this.selectView('overview');
    importButton.focus();
  }

  protected download(): void {
    const revision = this.store.exportRevision();
    if (!revision) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([revision.text], { type: 'application/json' }));
    try {
      link.href = url;
      link.download = revision.name;
      document.body.append(link);
      link.click();
      this.store.markExportRequested(revision.revision);
      this.exportStatus.set('Download requested for ' + revision.name + '.');
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  private confirmDiscard(action: 'replace' | 'close'): boolean {
    if(this.projects.project()?.planning?.requests.some(request=>request.plan?.items.some(item=>item.result))) {
      window.alert('This project links plan items to its adoption history. Save and close the project in Projects before discarding that history.');
      return false;
    }
    if (this.projects.project()) {
      return (
        !this.store.model() ||
        !this.projects.dirty() ||
        window.confirm(
          `The working model or history has changes outside the last project snapshot. Continue and ${action} this model?`,
        )
      );
    }
    return (
      !this.store.hasUnexportedChanges() ||
      window.confirm(
        `The active working revision has unexported changes. Continue and ${action} this model?`,
      )
    );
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
    const model = this.displayedDocument();
    if (!model) return;
    let message: string;
    try {
      await navigator.clipboard.writeText(model.text);
      message = 'JSON copied to clipboard.';
    } catch {
      message = 'Clipboard unavailable. Select and copy the JSON text directly.';
    }
    if (this.displayedDocument() === model && this.view() === 'raw') this.copyStatus.set(message);
  }
}
