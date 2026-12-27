import { InjectionToken } from '@angular/core';
import type { ModelSessionSnapshot } from '../model/model-revision';
import {
  readProjectPackage,
  writeProjectPackage,
  type ProjectDownload,
  type ProjectMetadata,
  type ProjectSnapshot,
} from './project-package';

import type { Planning } from '../planning/change-plan';

export interface ProjectPersistence {
  read(source: Blob): Promise<ProjectSnapshot>;
  prepare(
    project: ProjectMetadata,
    model: ModelSessionSnapshot,
    planning?: Planning,
    designs?: readonly import('../solution-design/design').Design[],
    specifications?: import('../specification/records').History,
    visualDesigns?: ProjectSnapshot['visualDesigns'],
    handoffs?: ProjectSnapshot['handoffs'],
    attempts?: ProjectSnapshot['attempts'],
    implementationFeedback?: ProjectSnapshot['implementationFeedback'],
  ): Promise<ProjectDownload>;
}

export const PROJECT_PERSISTENCE = new InjectionToken<ProjectPersistence>('Project persistence', {
  providedIn: 'root',
  factory: () => ({ read: readProjectPackage, prepare: writeProjectPackage }),
});
