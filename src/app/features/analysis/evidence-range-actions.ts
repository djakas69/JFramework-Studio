import { Component, computed, inject, input, output } from '@angular/core';
import type { EvidenceRange } from '../../core/analysis/analysis-document';
import { EvidencePackageStore } from '../../core/evidence-package/evidence-package-store';

@Component({
  selector: 'studio-evidence-range-actions',
  template: `
    @let state = coverage();
    @if (state.kind === 'exact') {
      @for (id of state.ids; track id) {
        <div class="selection">
          <span class="indicator added">Added · {{ id }}</span>
          <button
            type="button"
            [attr.aria-label]="'Remove from package: ' + id + ', ' + description()"
            (click)="remove(id)"
          >
            Remove from package
          </button>
        </div>
      }
    } @else {
      <div class="selection">
        @if (state.kind === 'covered') {
          <span class="indicator">Covered by {{ state.id }}</span>
        } @else if (state.kind === 'partial') {
          <span class="indicator">Partially covered</span>
        }
        <button
          type="button"
          [attr.aria-label]="'Add to Evidence Package: ' + description()"
          (click)="add()"
        >
          {{ compact() ? 'Add to package' : 'Add to Evidence Package' }}
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.3rem;
      min-width: 0;
    }
    .selection {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem 0.5rem;
    }
    .indicator {
      border-radius: 6px;
      background: var(--wash);
      color: var(--muted);
      padding: 0.2rem 0.4rem;
      font-size: 0.79rem;
      font-weight: 650;
    }
    .added {
      background: #e2f5f0;
      color: #005e57;
    }
    button {
      border: 1px solid var(--line);
      background: white;
      color: var(--teal);
      border-radius: 7px;
      padding: 0.42rem 0.67rem;
      cursor: pointer;
      font-size: 0.85rem;
      font-weight: 650;
    }
    button:hover {
      background: #e2f5f0;
    }
  `,
})
export class EvidenceRangeActions {
  private readonly store = inject(EvidencePackageStore);
  readonly range = input.required<EvidenceRange>();
  readonly description = input.required<string>();
  readonly compact = input(false);
  readonly feedback = output<string>();
  protected readonly coverage = computed(() => this.store.selectionCoverage(this.range()));

  protected add(): void {
    if (this.coverage().kind === 'exact') return;
    const result = this.store.add(this.range());
    this.feedback.emit(
      'error' in result
        ? result.error
        : result.id + ' added. Enter the selection reason in Feature Evidence Package.',
    );
  }

  protected remove(id: string): void {
    this.store.remove(id);
    this.feedback.emit(id + ' removed from the evidence package.');
  }
}
