import { Component, input, output } from '@angular/core';

@Component({
  selector: 'studio-artifact-input',
  template: `
    <input
      #file
      hidden
      type="file"
      [id]="inputId()"
      accept=".json,application/json"
      (change)="choose(file)"
    />
    <div>
      <button type="button" (click)="file.click()">
        {{ filename() ? 'Import another file' : label() }}
      </button>
      @if (filename()) {
        <span class="loaded" role="status">Loaded · {{ filename() }}</span>
      } @else if (reading()) {
        <span role="status">Validating {{ reading() }}…</span>
      } @else if (!failed()) {
        <span>No artifact loaded</span>
      }
    </div>
  `,
  styles: `
    :host {
      min-width: 0;
      display: block;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    button {
      font: inherit;
      font-weight: 650;
      color: var(--teal);
      background: white;
      border: 1px solid var(--line);
      border-radius: 7px;
      padding: 0.42rem 0.67rem;
      cursor: pointer;
    }
    span {
      color: var(--muted);
      overflow-wrap: anywhere;
      min-width: 0;
    }
    .loaded {
      color: var(--teal);
      font-weight: 650;
    }
  `,
})
export class ArtifactInput {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly filename = input('');
  readonly reading = input('');
  readonly failed = input(false);
  readonly selected = output<File>();

  protected choose(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) this.selected.emit(file);
  }
}
