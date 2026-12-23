import { computed, inject, Injectable, signal } from '@angular/core';
import { evidenceLocator, type EvidenceRange } from '../analysis/analysis-document';
import { AnalysisStore } from '../analysis/analysis-store';
import { ModelStore } from '../model/model-store';
import {
  artifactIdentity,
  compatibleArtifact,
  describeRange,
  type ArtifactIdentity,
  type EvidenceSelection,
} from './evidence-selection';
import {
  emptyScope,
  modelScopeSeed,
  scopeFields,
  scopeLists,
  type FeatureScope,
  type ScopeField,
  type ScopeList,
} from './feature-scope';
import { buildEvidencePackage, packageManifest, validatePackage } from './package-export';
import { evidencePlan, rangeUnits } from './package-plan';

interface Preview {
  readonly analysisRevision: number;
  readonly bytes: number;
  readonly filename: string;
  readonly milliseconds: number;
}

type SelectionCoverage =
  | { readonly kind: 'exact'; readonly ids: readonly string[] }
  | { readonly kind: 'covered'; readonly id: string }
  | { readonly kind: 'partial' }
  | { readonly kind: 'none' };

@Injectable({ providedIn: 'root' })
export class EvidencePackageStore {
  private readonly analysis = inject(AnalysisStore);
  private readonly model = inject(ModelStore);
  private readonly state = signal<{
    scope: FeatureScope;
    selections: readonly EvidenceSelection[];
    artifact: ArtifactIdentity | null;
  }>({ scope: emptyScope, selections: [], artifact: null });
  private readonly prepared = signal<Preview | null>(null);
  private readonly approval = signal(false);
  private nextId = 0;

  readonly scope = computed(() => this.state().scope);
  readonly selections = computed(() => this.state().selections);
  readonly artifact = computed(() => this.state().artifact);
  readonly seed = computed(() => modelScopeSeed(this.model.model()));
  readonly plan = computed(() => evidencePlan(this.selections(), this.artifact()));
  readonly findings = computed(() =>
    validatePackage(
      this.scope(),
      this.selections(),
      this.artifact(),
      this.analysis.document(),
      this.plan(),
    ),
  );
  readonly hasErrors = computed(() => this.findings().some((item) => item.severity === 'error'));
  readonly sourceAvailable = computed(() => {
    const artifact = this.artifact();
    return !!artifact && compatibleArtifact(artifact, this.analysis.document());
  });
  readonly preview = computed(() => {
    const prepared = this.prepared();
    return prepared?.analysisRevision === this.analysis.revision() && !this.hasErrors()
      ? prepared
      : null;
  });
  readonly approved = computed(() => !!this.preview() && this.approval());
  readonly reviewStatus = computed(() =>
    this.approved() ? 'Approved' : this.preview() ? 'Prepared' : 'Draft',
  );
  readonly manifest = computed(() => {
    const artifact = this.artifact();
    return artifact
      ? packageManifest(this.scope(), this.selections(), artifact, this.plan(), this.findings())
      : null;
  });
  readonly estimatedBytes = computed(() => {
    const document = this.analysis.document();
    if (!document || !this.sourceAvailable()) return null;
    const metadata = JSON.stringify(this.manifest(), null, 2);
    return (
      new TextEncoder().encode(metadata).byteLength +
      this.plan().blocks.reduce((sum, range) => sum + rangeUnits(document, range) + 115, 0)
    );
  });

  clear(): void {
    this.state.set({ scope: emptyScope, selections: [], artifact: null });
    this.prepared.set(null);
    this.approval.set(false);
    this.nextId = 0;
  }

  setField(field: ScopeField, value: string): void {
    this.setScope({ ...this.scope(), [field]: value });
  }

  setEntry(list: ScopeList, index: number, value: string): void {
    this.setScope({
      ...this.scope(),
      [list]: this.scope()[list].map((item, position) => (position === index ? value : item)),
    });
  }

  appendEntry(list: ScopeList): void {
    this.setScope({ ...this.scope(), [list]: [...this.scope()[list], ''] });
  }

  removeEntry(list: ScopeList, index: number): void {
    this.setScope({
      ...this.scope(),
      [list]: this.scope()[list].filter((_, position) => index !== position),
    });
  }

  fillFromModel(): boolean {
    const seed = this.seed();
    if (!seed) return false;
    const scope = this.scope();
    const update: Partial<FeatureScope> = {};
    for (const [field] of scopeFields) {
      if (!scope[field].trim() && seed[field]) Object.assign(update, { [field]: seed[field] });
    }
    for (const [list] of scopeLists) {
      if (!scope[list].length && seed[list]?.length) Object.assign(update, { [list]: seed[list] });
    }
    if (!Object.keys(update).length) return false;
    this.setScope({ ...scope, ...update });
    return true;
  }

  selectionCoverage(range: EvidenceRange): SelectionCoverage {
    if (!this.sourceAvailable()) return { kind: 'none' };

    const exact: string[] = [];
    let enclosing: EvidenceSelection | undefined;
    let overlaps = false;
    for (const selection of this.selections()) {
      const { startLine, endLine } = selection.locator;
      if (startLine === range.start && endLine === range.end) {
        exact.push(selection.id);
      } else if (startLine <= range.start && endLine >= range.end) {
        if (
          !enclosing ||
          endLine - startLine < enclosing.locator.endLine - enclosing.locator.startLine
        ) {
          enclosing = selection;
        }
      } else if (startLine <= range.end && endLine >= range.start) {
        overlaps = true;
      }
    }

    if (exact.length) return { kind: 'exact', ids: exact };
    if (enclosing) return { kind: 'covered', id: enclosing.id };
    return { kind: overlaps ? 'partial' : 'none' };
  }

  add(range: EvidenceRange): { readonly id: string } | { readonly error: string } {
    const document = this.analysis.document();
    if (!document) return { error: 'Import an analysis artifact before selecting evidence.' };
    const locator = evidenceLocator(document, range);
    if (!locator) return { error: 'Choose a valid original line range.' };
    const artifact = this.artifact();
    if (artifact && !compatibleArtifact(artifact, document)) {
      return {
        error:
          'This draft is bound to another artifact checksum. Reopen that report or remove its selections.',
      };
    }
    const id = 'E-' + String(++this.nextId).padStart(3, '0');
    const selection = { id, locator, ...describeRange(document, range), reason: '' };
    this.invalidate();
    this.state.update((state) => ({
      ...state,
      artifact: artifact ?? artifactIdentity(document),
      selections: [...state.selections, selection],
    }));
    return { id };
  }

  editSelection(id: string, value: Partial<Pick<EvidenceSelection, 'reason' | 'label'>>): void {
    this.invalidate();
    this.state.update((state) => ({
      ...state,
      selections: state.selections.map((item) => (item.id === id ? { ...item, ...value } : item)),
    }));
  }

  remove(id: string): void {
    this.invalidate();
    this.state.update((state) => {
      const selections = state.selections.filter((item) => item.id !== id);
      return { ...state, selections, artifact: selections.length ? state.artifact : null };
    });
  }

  prepare(): boolean {
    this.invalidate();
    const started = performance.now();
    const result = this.build();
    if (!result) return false;
    this.prepared.set({
      analysisRevision: this.analysis.revision(),
      bytes: result.blob.size,
      filename: result.filename,
      milliseconds: performance.now() - started,
    });
    return true;
  }

  approve(approved: boolean): boolean {
    if (!this.preview()) return false;
    this.approval.set(approved);
    return true;
  }

  exportApproved(): ReturnType<typeof buildEvidencePackage> {
    return this.approved() ? this.build() : null;
  }

  private build() {
    return buildEvidencePackage(
      this.scope(),
      this.selections(),
      this.artifact(),
      this.analysis.document(),
    );
  }

  private setScope(scope: FeatureScope): void {
    this.invalidate();
    this.state.update((state) => ({ ...state, scope }));
  }

  private invalidate(): void {
    this.approval.set(false);
    this.prepared.set(null);
  }
}
