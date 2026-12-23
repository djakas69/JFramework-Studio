import type { LoadedModel } from './json-model';
import type { ModelAdoptionRecord } from './model-adoption';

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
  readonly adoption?: ModelAdoptionRecord;
}

export interface RevisionSnapshot extends ModelRevision {
  readonly model: LoadedModel;
}

export interface ModelSessionSnapshot {
  readonly history: readonly RevisionSnapshot[];
  readonly active: number | null;
  readonly redo: readonly number[];
}

export function sameModelSession(left: ModelSessionSnapshot, right: ModelSessionSnapshot): boolean {
  return (
    left.history === right.history &&
    left.active === right.active &&
    left.redo.length === right.redo.length &&
    left.redo.every((id, index) => id === right.redo[index])
  );
}
