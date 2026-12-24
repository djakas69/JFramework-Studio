import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ModelStore } from '../../core/model/model-store';

@Component({
  selector: 'studio-revision-history',
  imports: [DatePipe, RouterLink],
  template: `
    <header>
      <h1>History</h1>
      <p>
        Studio revisions for the open model. Revision history is held in memory during the current
        session and can be preserved by saving a project package.
      </p>
    </header>
    <nav>
      <a routerLink="/model-explorer">Model Explorer</a>
      <a routerLink="/model-explorer/edit">Controlled Model Editing</a>
    </nav>
    @if (store.model()) {
      <div class="actions">
        <button type="button" [disabled]="!store.canUndo()" (click)="store.undo()">Undo</button>
        <button type="button" [disabled]="!store.canRedo()" (click)="store.redo()">Redo</button>
        <span role="status">Active Studio revision R{{ store.activeId() }}</span>
      </div>
      @for (revision of store.history().slice().reverse(); track revision.id) {
        <article>
          <h2>
            R{{ revision.id }}
            @if (revision.id === store.activeId()) {
              <small>Active</small>
            }
          </h2>
          <p>
            {{ revision.timestamp | date: 'medium' }}
            @if (revision.parent !== null) {
              · Parent R{{ revision.parent }}
            }
          </p>
          @if (revision.adoption; as adoption) {
            <p><strong>Adopted reconciled candidate</strong> · {{ adoption.feature.name }}</p>
            <p>
              <code>{{ adoption.id }}</code>
            </p>
            <p>
              Source review <code>{{ adoption.reviewPackageId }}</code>
            </p>
            @if (adoption.reconciliation.evolution?.planning; as source) {
              <p>
                <a
                  routerLink="/business-requests"
                  [queryParams]="{
                    project: adoption.reconciliation.evolution?.base?.projectId,
                    request: source.requestId,
                    plan: source.planId,
                    item: source.itemId,
                  }"
                  [fragment]="source.itemId"
                  >{{ source.requestId }} · {{ source.planId }} · {{ source.itemId }}</a
                >
              </p>
            }
            @if (revision.id === store.activeId()) {
              <a routerLink="/ai-workspace/adoption">Open Model Adoption Workspace</a>
            }
          } @else if (revision.change; as change) {
            <p>
              <strong>{{ change.operation }}</strong> · {{ change.transaction }}
            </p>
            <p>{{ change.reason }}</p>
            <p>{{ change.validation }}</p>
            <details>
              <summary>{{ change.locations.length }} modified locations</summary>
              <ul>
                @for (location of change.locations; track location.offset) {
                  <li>
                    <code>{{ location.path }}</code> · base character {{ location.offset }}
                  </li>
                }
              </ul>
            </details>
          } @else {
            <p>Original imported snapshot</p>
          }
        </article>
      }
    } @else {
      <article>
        <h2>No model open</h2>
        <p>Import a JSON model to start a revision history.</p>
      </article>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    h1 {
      font-size: clamp(1.9rem, 3.6vw, 2.8rem);
    }
    h2 {
      font-size: 1.16rem;
    }
    header p {
      color: var(--muted);
    }
    article {
      padding: 1rem;
      background: white;
      border: 1px solid var(--line);
      border-radius: 12px;
      overflow-wrap: anywhere;
    }
    nav,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.65rem;
      align-items: center;
    }
    a,
    summary {
      color: var(--teal);
      font-weight: 650;
    }
    summary {
      cursor: pointer;
    }
    button {
      border: 1px solid var(--line);
      border-radius: 7px;
      background: white;
      padding: 0.35rem 0.65rem;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.55;
      cursor: default;
    }
    small {
      color: var(--teal);
    }
  `,
})
export class RevisionHistory {
  protected readonly store = inject(ModelStore);
}
