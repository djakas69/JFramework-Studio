# Project Workspace

Projects is the entry point for creating, opening, saving and closing a portable Studio project. Create an empty project or explicitly use the current working model and all its revisions. Model Explorer can still import and inspect a standalone model. A project has one active working model and a stable project ID independent of feature, model, Studio and revision versions.

## Runtime and persistence

`ModelStore` owns the current working model, full revision history and Redo path. The project coordinator retains metadata and a reference to the last verified snapshot for change detection. It reads the Model Store session directly when preparing a download. Import validates the complete decoded snapshot before installing the model and history in one store update. Model, reference, graph and impact views continue to derive their data from the same existing model signals.

The `PROJECT_PERSISTENCE` injection token provides a `ProjectPersistence` implementation with operations to read a complete snapshot and prepare a validated export. The current provider uses the portable JSON codec. A future storage provider can supply a validated snapshot through the same boundary. A provider must deliver a whole consistent snapshot before Studio can replace the active model. Model editing and adoption have no dependency on a storage provider.

## Project lifecycle

- New Project from the working model retains its model content, active ID and history. Starting an empty project alongside a standalone working model requires confirmation to replace the model.
- Save Project prepares, then revalidates the package. Changes to the Model Store during preparation require a retry. The export request records the snapshot used for change detection. The browser does not report durable storage to Studio.
- Open Project validates the selected package before requesting any necessary replacement confirmation. A validation failure or cancellation preserves the current project, history, model and session state.
- Close Project and replacement prompt for confirmation if the current project changed since its last imported or exported snapshot. Studio requests the browser's standard tab-close warning when it detects changes. Browser support and interaction determine whether that warning appears.
- Project replacement and closure clear attached reports and transient AI Workspace, evidence selection, reconciliation and adoption state. Revision-bound editing proposals and navigation are invalidated with the Model Store epoch. The imported revision IDs and parent links retain their original values.

## Planning state

Studio v0.18.0 keeps business requests and change plans in the same project session and portable snapshot. Recording business analysis changes the project's dirty state independently of the model revision counter. Opening a snapshot validates the entire project, including any planning extension, before replacing the active session. Starting or closing a project clears the previous planning context.

Revision changes invalidate analysis, including a return to the same snapshot through Undo and Redo. Revalidation requires the developer to review the current feature and reference bindings. A linked adoption records its original review and a result reference on the plan item. To preserve this trace, close the project through Projects before replacing a standalone model with linked adoption history. [Planning contract](BUSINESS_REQUESTS.md)

## Provenance

Adopted revisions retain their complete review and exact original reconciliation request and response. Projects independently validate the original packages, model digest, adoption identifier, governing decision revisions, parent identity and recorded authorization. The saved model JSON remains the source of model declarations. The project can derive outstanding issues and prior review assessments from the preserved package without recreating them.

External analysis reports remain attachable through Analysis Explorer. Studio displays the model's declared report identity and verifies a reattached report through the existing checksum comparison. The decoded project resumes with no attached source report. Embedded evidence excerpts remain available in the preserved review context.

Project format 0.1 supports complete working history, including abandoned branches and a recorded Redo path. It excludes unsaved operation drafts, pending approvals, temporary downloads, AI Workspace imports unrelated to saved provenance, view selections, filters and layout state. Reopening retains historical authorization as provenance with the lifecycle of the adopted working revision.

[Project package format](PROJECT_PACKAGE_FORMAT.md)
