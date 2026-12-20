import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { linkedModelOffset } from '../../../core/model/model-link';
import { ModelStore } from '../../../core/model/model-store';
import { SemanticModel } from '../../../core/model/semantic-model';
import { emptyDraft, sourceRows, type EditDraft, type EditOperation } from './candidate-document';
import { eligibleElement, scalarProperties } from './edit-policy';
import { ModelTransactions } from './model-transactions';

@Component({
  selector: 'studio-controlled-editor',
  imports: [RouterLink],
  providers: [ModelTransactions],
  templateUrl: './controlled-editor.html',
  styleUrl: './controlled-editor.scss',
})
export class ControlledEditor {
  protected readonly store = inject(ModelStore);
  protected readonly actions = inject(ModelTransactions);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly index = inject(SemanticModel).index;
  private readonly rows = computed(() => {
    const model = this.store.model();
    return model ? sourceRows(model) : new Map();
  });
  protected readonly draft = linkedSignal<EditDraft>(() => ({
    ...emptyDraft,
    elementOffset: linkedModelOffset(this.params, this.store.revision(), 'element'),
  }));
  protected readonly query = signal('');
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly selected = computed(() =>
    this.index()?.elements.find((element) => element.identityOffset === this.draft().elementOffset),
  );
  protected readonly matching = computed(() => {
    const query = this.query().trim().toLowerCase();
    return (
      this.index()?.elements.filter(
        (element) =>
          (element.identifier.toLowerCase().includes(query) ||
            element.name?.toLowerCase().includes(query)) &&
          eligibleElement(element, this.rows().get(element.node.offset)!),
      ) ?? []
    );
  });
  protected readonly choices = computed(() => {
    const list = this.matching().slice(0, 40);
    const selected = this.selected();
    return selected && !list.includes(selected) ? [selected, ...list] : list;
  });
  protected readonly properties = computed(() => {
    const model = this.store.model();
    const element = this.selected();
    return model && element ? scalarProperties(model, this.rows(), element) : [];
  });
  protected readonly property = computed(() =>
    this.properties().find((item) => item.offset === this.draft().propertyOffset),
  );
  protected readonly operations = [
    { id: 'modify-property', label: 'Modify Property' },
    { id: 'rename', label: 'Rename Identifier' },
    { id: 'remove', label: 'Remove Element' },
  ] as const;
  protected readonly operationLabels = {
    'modify-property': 'Modify Property',
    rename: 'Rename Identifier',
    remove: 'Remove Element',
  };

  protected update(changes: Partial<EditDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
    this.actions.discard();
    this.message.set('');
    this.error.set('');
  }

  protected choose(value: string): void {
    this.update({
      elementOffset: value ? Number(value) : null,
      propertyOffset: null,
      value: '',
      allowTypeChange: false,
    });
  }

  protected setOperation(value: string): void {
    if (this.operations.some((operation) => operation.id === value)) {
      this.update({
        operation: value as EditOperation,
        propertyOffset: null,
        value: '',
        updateReferences: false,
        allowTypeChange: false,
      });
    }
  }

  protected prepare(event: Event): void {
    event.preventDefault();
    this.error.set(this.actions.prepare(this.draft()) ?? '');
    this.message.set('');
  }

  protected discard(): void {
    this.actions.discard();
    this.draft.set(emptyDraft);
    this.query.set('');
    this.error.set('');
    this.message.set('Proposal discarded.');
  }

  protected commit(): void {
    if (this.actions.commit()) {
      this.error.set('');
      this.message.set('Committed working revision R' + this.store.activeId() + '.');
    } else this.error.set('Commit could not complete. The current working revision is unchanged.');
  }

  protected restore(direction: 'undo' | 'redo'): void {
    const restored = direction === 'undo' ? this.store.undo() : this.store.redo();
    if (restored) {
      this.error.set('');
      this.message.set('Restored working revision R' + this.store.activeId() + '.');
    }
  }
}
