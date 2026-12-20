import type { LoadedModel } from './json-model';

export interface RevisionChange {
  readonly transaction: string;
  readonly operation: string;
  readonly reason: string;
  readonly locations: readonly { readonly path: string; readonly offset: number }[];
  readonly validation: string;
}

export interface ModelRevision {
  readonly id: number;
  readonly parent: number | null;
  readonly timestamp: string;
  readonly change?: RevisionChange;
}

export interface RevisionSnapshot extends ModelRevision {
  readonly model: LoadedModel;
}
