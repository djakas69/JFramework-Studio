import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnalysisStore } from '../../core/analysis/analysis-store';
import {
  declaredEvidence,
  evidenceStatus,
  verifyBaseline,
} from '../../core/analysis/baseline-evidence';
import type { JsonNode, LoadedModel } from '../../core/model/json-model';

@Component({
  selector: 'studio-model-evidence-links',
  imports: [RouterLink],
  template: `
    @if (locators().length) {
      <details>
        <summary>Declared evidence · {{ locators().length }}</summary>
        <ul>
          @for (item of locators(); track item.locator.offset) {
            <li>
              <strong>{{ item.locator.artifact || 'Unspecified artifact' }}</strong>
              @if (item.locator.range; as range) {
                <span> · lines {{ range.start }}–{{ range.end }}</span>
              }
              <code>{{ item.locator.path }}</code>
              <p>{{ item.message }}</p>
              @if (item.navigable && item.locator.range; as range) {
                <a
                  routerLink="/analysis"
                  [queryParams]="{
                    artifactRevision: store.revision(),
                    start: range.start,
                    end: range.end,
                  }"
                  >Open evidence range</a
                >
              }
            </li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    details {
      border-top: 1px solid var(--line);
      padding: 0.55rem 0.85rem;
      overflow-wrap: anywhere;
    }
    summary,
    a {
      color: var(--teal);
      cursor: pointer;
      font-weight: 650;
    }
    ul {
      max-height: 16rem;
      overflow: auto;
      padding-left: 1rem;
      margin: 0.45rem 0 0;
      font-size: 0.84rem;
    }
    li + li {
      margin-top: 0.4rem;
    }
    code {
      display: block;
    }
    p {
      color: var(--muted);
    }
  `,
})
export class ModelEvidenceLinks {
  readonly model = input.required<LoadedModel>();
  readonly node = input.required<JsonNode>();
  readonly path = input.required<string>();
  protected readonly store = inject(AnalysisStore);
  protected readonly locators = computed(() => {
    const document = this.store.document();
    const verification = verifyBaseline(this.model(), document);
    return declaredEvidence(this.node(), this.path()).map((locator) => ({
      locator,
      ...evidenceStatus(locator, verification, document),
    }));
  });
}
