import { Injectable, computed, inject } from '@angular/core';
import { ModelStore } from './model-store';
import { buildSemanticIndex } from './semantic-index';

@Injectable({ providedIn: 'root' })
export class SemanticModel {
  private readonly store = inject(ModelStore);

  readonly index = computed(() => {
    const model = this.store.model();
    return model ? buildSemanticIndex(model) : null;
  });
}
