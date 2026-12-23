import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isObject, strings } from '../../core/ai-workspace/artifact-json';
import { AnalysisStore } from '../../core/analysis/analysis-store';
import { baselineMessages, verifyBaseline } from '../../core/analysis/baseline-evidence';
import { entries, textValue, type JsonNode } from '../../core/model/json-model';
import { readableFileSize } from '../../core/model/model-presentation';
import { ProjectWorkspaceStore } from '../../core/project/project-workspace-store';
import { projectFormatVersion } from '../../core/project/project-package';

function property(node: JsonNode | undefined, key: string): JsonNode | undefined {
  if (!node) return undefined;
  const found = [...entries(node)].filter((entry) => entry.key === key);
  return found.length === 1 ? found[0]?.node : undefined;
}

function records(value: unknown) {
  return Array.isArray(value) ? value.filter(isObject) : [];
}

@Component({
  selector: 'studio-project-workspace',
  imports: [DatePipe, RouterLink],
  templateUrl: './project-workspace.html',
  styleUrl: './project-workspace.scss',
})
export class ProjectWorkspace {
  protected readonly store = inject(ProjectWorkspaceStore);
  private readonly analysis = inject(AnalysisStore);
  protected readonly creating = signal(false);
  protected readonly formatVersion = projectFormatVersion;
  protected readonly baselineMessages = baselineMessages;
  protected readonly baseline = computed(() =>
    verifyBaseline(this.store.models.model(), this.analysis.document()),
  );
  protected readonly feature = computed(() => {
    const root = this.store.models.model()?.root;
    const metadata = property(root, 'metadata');
    const scope = property(root, 'featureScope');
    const read = (node: JsonNode | undefined) => node && textValue(node);
    return {
      id: read(property(scope, 'identifier')) ?? read(property(metadata, 'featureIdentifier')),
      name: read(property(scope, 'name')) ?? read(property(metadata, 'feature')),
    };
  });
  protected readonly adoption = computed(() => {
    const { active, history } = this.store.models.session();
    for (let id = active; id !== null;) {
      const revision = history[id - 1]!;
      if (revision.adoption) return revision.adoption;
      id = revision.parent;
    }
    return null;
  });
  protected readonly outstanding = computed(() => {
    const adoption = this.adoption();
    if (!adoption) return null;
    const review = adoption.review.data;
    const issues = isObject(review['unresolvedIssues']) ? review['unresolvedIssues'] : {};
    const original = adoption.originalResponse.data;
    const request = adoption.originalRequest.data;
    const intent = isObject(request['intentPackage']) ? request['intentPackage'] : {};
    const candidateReview = isObject(intent['candidateReview']) ? intent['candidateReview'] : {};
    const limitations = [
      ...new Set(
        [
          candidateReview['knownLimitations'],
          intent['knownLimitations'],
          request['limitations'],
          original['knownLimitations'],
          review['knownLimitations'],
        ].flatMap((value) => (strings(value) ? value : [])),
      ),
    ];
    return {
      decisions: records(review['decisionReviews']),
      questions: records(original['unresolvedQuestions']),
      evidence: records(issues['originalEvidenceRequestTracking']),
      additional: records(original['additionalEvidenceRequests']),
      conflicts: records(original['unresolvedConflicts']),
      checks: records(review['functionalVerification']),
      limitations,
    };
  });

  protected snapshotSize(bytes: number): string {
    const readable = readableFileSize(bytes);
    const exact = `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
    return readable === exact ? readable : `${readable} · ${exact}`;
  }

  protected create(name: string, description: string, useWorkingModel: boolean): void {
    if (this.store.create(name, description, useWorkingModel, (message) => window.confirm(message)))
      this.creating.set(false);
  }

  protected async open(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file && (await this.store.open(file, (message) => window.confirm(message))))
      this.creating.set(false);
  }

  protected close(): void {
    if (this.store.close((message) => window.confirm(message))) this.creating.set(false);
  }

  protected save(): void {
    void this.store.save(({ filename, blob }) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  }
}
