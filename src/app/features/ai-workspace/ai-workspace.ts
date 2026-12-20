import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { lineIndex, lineText } from '../../core/analysis/analysis-document';
import { AiWorkspaceStore } from '../../core/ai-workspace/ai-workspace-store';
import {
  modelGenerationProfile,
  modelGenerationResponseContract,
} from '../../core/ai-workspace/model-generation-profile';
import {
  generationLimitations,
  generationTask,
} from '../../core/ai-workspace/model-generation-request';
import { scopeFields, scopeLists } from '../../core/evidence-package/feature-scope';
import { readableFileSize } from '../../core/model/model-presentation';

const sections = [
  'Input',
  'Generation Configuration',
  'Request Preview',
  'Review and Export',
] as const;
const previewLines = 80;

@Component({
  selector: 'studio-ai-workspace',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './ai-workspace.html',
  styleUrl: './ai-workspace.scss',
})
export class AiWorkspace {
  protected readonly store = inject(AiWorkspaceStore);
  protected readonly sections = sections;
  protected readonly section = signal<(typeof sections)[number]>('Input');
  protected readonly status = signal('');
  protected readonly task = generationTask;
  protected readonly fields = scopeFields;
  protected readonly lists = scopeLists;
  protected readonly limitations = generationLimitations;
  protected readonly size = readableFileSize;
  protected readonly profile = modelGenerationProfile;
  protected readonly profileSections = [
    {
      label: 'Required for this workflow',
      items: Object.entries(modelGenerationProfile.requiredSections),
    },
    { label: 'Optional sections', items: Object.entries(modelGenerationProfile.optionalSections) },
  ];
  protected readonly contract = modelGenerationResponseContract;
  protected readonly responseFields = Object.entries(this.contract.fields);
  private readonly blockChoice = signal('');
  protected readonly offset = signal(0);
  protected readonly pageSize = previewLines;
  protected readonly block = computed(() => {
    const blocks = this.store.snapshot()?.data.content;
    return blocks?.find((item) => item.id === this.blockChoice()) ?? blocks?.[0];
  });
  private readonly starts = computed(() => lineIndex(this.block()?.text ?? ''));
  protected readonly originalLines = computed(() => {
    const block = this.block();
    if (!block) return [];
    const offset = this.offset();
    return Array.from(
      { length: Math.min(previewLines, block.endLine - block.startLine + 1 - offset) },
      (_, i) => ({
        number: block.startLine + offset + i,
        text: lineText(block.text, this.starts(), offset + i + 1),
      }),
    );
  });
  protected readonly mappings = computed(
    () =>
      new Map(this.store.snapshot()?.data.selectionMappings.map((item) => [item.evidenceId, item])),
  );

  protected open(section: (typeof sections)[number]): void {
    this.section.set(section);
    this.status.set('');
  }

  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      this.resetInputView();
      await this.store.importFile(file);
    }
  }

  protected async useSession(): Promise<void> {
    this.resetInputView();
    try {
      if (!(await this.store.importApprovedPackage()) && this.store.input().kind === 'empty')
        this.status.set('Prepare and approve the session package before importing it.');
    } catch {
      this.status.set('The browser could not read the approved session export.');
    }
  }

  protected close(): void {
    this.resetInputView();
    this.store.close();
  }

  protected selectBlock(id: string): void {
    this.blockChoice.set(id);
    this.offset.set(0);
  }

  protected page(direction: number): void {
    this.offset.update((offset) => offset + direction * previewLines);
  }

  protected async copy(kind: 'instructions' | 'request'): Promise<void> {
    const request = kind === 'instructions' ? this.store.preview() : this.store.exportApproved();
    if (!request) return;
    try {
      await navigator.clipboard.writeText(
        kind === 'instructions' ? request.instructions : request.json,
      );
      this.status.set(
        kind === 'instructions'
          ? 'Generated instructions copied.'
          : 'Complete request JSON copied.',
      );
    } catch {
      this.status.set('The browser denied clipboard access.');
    }
  }

  protected download(): void {
    const request = this.store.exportApproved();
    if (!request) return;
    const link = document.createElement('a');
    let url: string | undefined;
    try {
      url = URL.createObjectURL(request.blob);
      link.href = url;
      link.download = request.filename;
      document.body.append(link);
      link.click();
      this.status.set('Download requested for ' + request.filename + '.');
    } catch {
      this.status.set('The browser could not start the request download.');
    } finally {
      link.remove();
      if (url) {
        const issued = url;
        setTimeout(() => URL.revokeObjectURL(issued), 1000);
      }
    }
  }

  private resetInputView(): void {
    this.selectBlock('');
    this.status.set('');
  }
}
