import { Injectable, computed, inject, linkedSignal } from '@angular/core';
import { ModelStore } from '../../../core/model/model-store';
import { SemanticModel } from '../../../core/model/semantic-model';
import { projectDependencies } from '../../dependencies/dependency-graph-data';
import { analyzeChange } from '../../dependencies/impact/change-impact-engine';
import { createProposal, initialDraft } from '../../dependencies/impact/change-proposal';
import { prepareDocument, type EditDraft, type PreparedDocument } from './candidate-document';
import { validateCandidate, type CandidateValidation } from './candidate-validation';

interface Transaction {
  readonly id: string;
  readonly base: number;
  readonly draft: EditDraft;
  readonly document: PreparedDocument;
  readonly impact?: ReturnType<typeof analyzeChange>;
  readonly previewed?: boolean;
  readonly validation?: CandidateValidation;
  readonly approved?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ModelTransactions {
  private readonly models = inject(ModelStore);
  private readonly semantic = inject(SemanticModel);
  private readonly pending = linkedSignal<Transaction | null>(() => {
    this.models.revision();
    return null;
  });
  private identity = 0;
  readonly transaction = computed(() => {
    const pending = this.pending();
    return pending?.base === this.models.revision() ? pending : null;
  });

  prepare(draft: EditDraft): string | null {
    this.discard();
    const model = this.models.model();
    const index = this.semantic.index();
    if (!model || !index) return 'Import a model first.';
    const document = prepareDocument(model, index, draft);
    if ('error' in document) return document.error;
    const recorded = new Set(this.models.history().map(({ change }) => change?.transaction));
    let id: string;
    do {
      id = 'TX-' + ++this.identity;
    } while (recorded.has(id));
    this.pending.set({
      id,
      base: this.models.revision(),
      draft: { ...draft },
      document,
    });
    return null;
  }

  analyze(): boolean {
    const transaction = this.transaction();
    const model = this.models.model();
    const index = this.semantic.index();
    if (!transaction || !model || !index) return false;
    const draft = transaction.draft;
    const proposal = createProposal(model, transaction.document.target, {
      ...initialDraft,
      type: draft.operation,
      propertyOffset: draft.propertyOffset,
      proposedValue: draft.value,
      description: draft.reason,
    });
    if ('error' in proposal) return false;
    this.pending.set({
      ...transaction,
      impact: analyzeChange(index, projectDependencies(index), proposal.proposal),
      previewed: false,
      validation: undefined,
      approved: false,
    });
    return true;
  }

  preview(): boolean {
    const transaction = this.transaction();
    if (!transaction?.impact) return false;
    this.pending.set({ ...transaction, previewed: true });
    return true;
  }

  validate(): boolean {
    const transaction = this.transaction();
    const model = this.models.model();
    const index = this.semantic.index();
    if (!transaction?.previewed || !model || !index) return false;
    const validation = validateCandidate(
      model,
      index,
      transaction.document,
      transaction.document.text,
    );
    this.pending.set({ ...transaction, validation, approved: false });
    return validation.passed;
  }

  approve(approved: boolean): boolean {
    const transaction = this.transaction();
    if (!transaction?.validation?.passed) return false;
    this.pending.set({ ...transaction, approved });
    return true;
  }

  commit(): boolean {
    const transaction = this.transaction();
    const candidate = transaction?.validation?.candidate;
    if (!transaction?.approved || !transaction.validation?.passed || !candidate) return false;
    const validation = transaction.validation;
    const committed = this.models.commitRevision(transaction.base, candidate, {
      transaction: transaction.id,
      operation: transaction.draft.operation,
      reason: transaction.draft.reason,
      locations: transaction.document.locations.map(({ path, offset }) => ({
        path,
        offset: offset + candidate.offset,
      })),
      validation: `Passed with ${validation.findings.filter((finding) => finding.severity === 'warning').length} warning(s)`,
    });
    if (committed) this.discard();
    return committed;
  }

  discard(): void {
    this.pending.set(null);
  }
}
