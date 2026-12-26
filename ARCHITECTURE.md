# JFramework Studio architecture

## MVP 23 · Design Handoff

The [handoff workspace](DESIGN_HANDOFF.md) projects saved Designer versions through the existing visual index and impact analysis. Specification preparation accepts a visual origin and calls the existing review and authorization gates. Project persistence owns the optional request history. The read-only Explorer supplies navigation.

## Frontend structure

The application uses Angular 22, TypeScript 6, standalone components, Angular Router and SCSS. TypeScript strict mode and Angular strict template checking apply throughout the application.

| Location | Responsibility |
| --- | --- |
| `src/app/core/` | Navigation sequence and shared route labels |
| `src/app/core/model/` | Application-level signals store, strict parsing, structural checks, source locations and derived semantic and reference indexes |
| `src/app/core/analysis/` | Independent evidence store, local worker import, line and heading indexes, search and baseline verification |
| `src/app/core/evidence-package/` | Session-local feature scope, artifact-bound selections, interval planning, validation and package export |
| `src/app/core/ai-workspace/` | Evidence-package import, source re-verification, versioned generation contracts, deterministic request construction and exact-preview approval |
| `src/app/core/ai-workspace/candidate-review/` | Artifact association, candidate contract and scope checks, isolated indexing, trace resolution, developer assessments, acceptance and review export |
| `src/app/core/ai-workspace/reconciliation/` | Independent intent import, history replay, operative scope derivation, deterministic request construction and exact export approval |
| `src/app/core/ai-workspace/reconciliation-review/` | Independent request and response import, stable-ID structural comparison, source protection, traceability and verification checks, and exact review export |
| `src/app/core/ai-workspace/adoption/` | Independent review package verification, eligibility, revision-bound proposals and exact adoption exports |
| `src/app/core/developer-intent/` | Independent review package validation, decision lifecycle and history, question states, explicit scope and link checks, and exact intent export |
| `src/app/layout/` | Header, collapsible sidebar and footer |
| `src/app/features/home/` | Introduction page, static content and responsive HTML and CSS diagrams |
| `src/app/features/model-explorer/` | Import and inspection views, hierarchy, search and structural statistics |
| `src/app/features/model-explorer/editing/` | Source-backed candidates, actual candidate validation and controlled transactions |
| `src/app/features/dependencies/` | Read-only Reference Explorer, targeted diagnostics, bounded graph projection and Cytoscape rendering |
| `src/app/features/dependencies/impact/` | Transient proposal form, hypothetical identifier resolution, bounded review candidates and impact visualization |
| `src/app/features/history/` | Session-local Studio revision history and snapshot undo and redo |
| `src/app/features/analysis/` | Report overview, outline, Evidence Explorer and bounded Raw Analysis windows |
| `src/app/features/analysis/evidence-package/` | Scope, selection review and local export preview |
| `src/app/features/ai-workspace/` | Input, generation configuration, bounded request preview and approved copy or download |
| `src/app/features/ai-workspace/candidate-review/` | Candidate inspection, evidence and follow-up review, and accepted-candidate downloads |
| `src/app/features/ai-workspace/reconciliation/` | Reconciliation input, approved decision and scope inspection, unresolved context, preview and local export |
| `src/app/features/ai-workspace/reconciliation-review/` | Before and after inspection, agent outcomes, evidence, unresolved issues, assessments and two-gate export |
| `src/app/features/ai-workspace/adoption/` | Adoption comparison, outstanding context, provenance, explicit authorization and local export |
| `src/app/features/developer-intent/` | Feature and question review, decision and constraint editing, isolated source inspection and approval |
| Other `src/app/features/` folders | Path, title and navigation metadata for each planned feature |
| `src/app/shared/` | Route-title-driven placeholder shared by the planned features |

The root component owns shell layout and navigation visibility. The sidebar starts open above 760 px and collapsed at narrower widths, with independent toggle state for each layout. A successful navigation on a narrow screen closes the sidebar and moves focus to the main content. Angular Router marks the current link and lazy-loads Home, Model Explorer, the Dependencies views and the shared placeholder. Unknown paths return to Home.

## Model and system boundaries

The JFramework JSON Model is the Primary Source of Information for modeled applications. Studio derives its read-only inspection and reference views from that model. The Home page's copy and illustrations describe JFramework itself. Application-specific facts, interpretation and developer intent belong in the model workflow.

Analysis algorithms are planned for the server side. Source integration components will send inputs to the planned JFramework API through an independent integration boundary. The presentation layer has no runtime dependency on a source language, repository provider or AI agent.

## Import and inspection

The root-provided `ModelStore` owns the current model and the latest import attempt. A successful attempt replaces the loaded snapshot atomically. A failed attempt reports errors while retaining the loaded snapshot. Closing the model or starting a newer import invalidates pending reads. The same store persists across in-app navigation for the lifetime of the running page.

The browser reads UTF-8 bytes through the file input. The original decoded text retains whitespace, line endings and any UTF-8 BOM. The store also holds a frozen JSON syntax tree produced by `jsonc-parser` in strict JSON mode, file metadata, model metadata references and structural warnings. Source offsets let views show exact numeric tokens and distinguish repeated keys. The parser tree preserves source order, property occurrences and unknown content. Rendering uses Angular text bindings.

Overview reads metadata references from the snapshot. Explorer derives rows with parent references and uses source offsets for row identity. Search matches case-insensitive substrings of property names and scalar values, including the values of fields such as `id` and `name`. It keeps matching nodes and their ancestor branches visible. Object keys in the displayed JSON path use quoted bracket notation and array indices use numeric brackets. Repeated keys share a textual path and remain separate rows.

Statistics derive from the same parsed tree. Raw JSON displays and copies either the active working text or the original imported text. The application stores models in memory and has no import endpoint, storage integration or background upload.

## Analysis evidence

`AnalysisStore` owns the current read-only evidence artifact separately from `ModelStore`. The import worker checks encoding, hashes original bytes and builds line and heading indexes. Whole-report search runs in cooperative batches, and the viewer draws only a bounded window. The model's declared baseline is compared with the artifact through SHA-256. Model Explorer exposes original ranges for verified declared locators. Opening or closing evidence has no effect on the modeled application. See [Analysis import design](ANALYSIS_IMPORT_DESIGN.md).

## Feature scope and evidence packages

`EvidencePackageStore` owns the session-local scope draft, original evidence locators, artifact identity and review state. Report text remains in `AnalysisStore`. Package content is computed from its selected line intervals. The builder merges overlapping or adjacent ranges and preserves each selection ID and reason through an explicit block mapping. Validation and approval are tied to the current draft and artifact revision. An approved export creates a local versioned JSON package. Optional model initialization fills empty scope fields only after developer action and leaves `ModelStore` unchanged. [Evidence package builder design](EVIDENCE_PACKAGE_BUILDER_DESIGN.md)

## AI Workspace and generation artifacts

`AiWorkspaceStore` holds a frozen package snapshot and immutable generation configuration. Input bytes follow the same structural checks whether they come from a file or from `EvidencePackageStore.exportApproved()`. The importer retains the original byte digest and uses existing analysis identity and exact line slices for optional source verification. The Analysis and Model stores remain independently managed.

A versioned instruction template, generation profile and response contract supply the request builder. The builder derives a stable identity from the byte digest, exact configuration and format versions and produces one serialized JSON string and its UTF-8 Blob. The UI previews metadata and bounded content lines. Approval binds to the same prepared object used for clipboard and local file output. Input and configuration changes clear it immediately. This artifact boundary preserves provider independence for future integration. [AI Workspace design](AI_WORKSPACE_DESIGN.md) · [Request format](MODEL_GENERATION_REQUEST_FORMAT.md)

## AI response and candidate review

`CandidateReviewStore` owns the independently validated request, immutable response, session-local manual decisions and review approval. It reads the approved request export and Analysis Store without writing into either store. Candidate inspection builds a separate model snapshot and semantic index from the exact candidate source slice. The shared Model Tree uses that snapshot and links back to review traces.

Trace validation resolves the candidate occurrence and original package mapping separately from developer assessment. Source verification can add a revision-bound Analysis Explorer link when the live report and embedded text match. Acceptance serializes standalone candidate JSON and a complete review package with the original envelopes and manual decisions. Input changes revoke acceptance and reset decisions. Decision edits revoke acceptance and retain the other decisions. [AI response review design](AI_RESPONSE_REVIEW_DESIGN.md) · [Review package format](CANDIDATE_REVIEW_PACKAGE_FORMAT.md)

## Developer intent

`DeveloperIntentStore` owns the independently validated review context, local question states, decision revisions and exact export approval. The review importer reuses request association, scope checks, candidate indexing and traceability validation. The shared evidence resolver maps explicit intent links to original embedded lines. Live Analysis Store data supplies optional source verification without changing the imported context.

Constraints share the decision type and history model. Structural conflicts use explicit targets, links and statuses. Candidate and evidence inspection remains read-only. Export embeds the original review once with the approved and unresolved intent records. Candidate or working model reconciliation is a separate future operation. [Workspace design](DEVELOPER_INTENT_WORKSPACE_DESIGN.md) · [Intent package format](DEVELOPER_INTENT_PACKAGE_FORMAT.md)

## Model reconciliation request

`ReconciliationStore` owns the independently validated intent snapshot, configuration and exact prepared approval. The importer shares Candidate Review validation and the Developer Intent rules. History replay checks the current decision against the last live revision and verifies approval transitions. Approved revisions and their corresponding explicit scope proposals supply the operative boundary.

The versioned request references operative and non-operative context inside one embedded original intent package. The SHA-256 of the exact intent bytes, format versions, task and configuration determine request identity. Input and configuration changes revoke preview and approval. The workspace uses the approved Developer Intent session export as an optional input and owns no active model, Analysis Store state or provider connection. [Reconciliation design](MODEL_RECONCILIATION_DESIGN.md) · [Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md)

## Model reconciliation review

`ReconciliationReviewStore` owns paired immutable artifacts, independent developer assessments and exact export approval. The review reuses the request manifest and intent validators. Model correspondence is built independently of agent outcomes, and trace validation matches declared locations to calculated changes. Protected source context, original trace link destinations and supported verification references are checked before candidate acceptance.

The approval snapshot serializes authentic request and response objects beside review state. The candidate download uses its exact original JSON slice. `ArtifactInput` presents loaded filenames and repeat selection across JSON-workspace imports while validation and hashing remain store responsibilities. [Review design](MODEL_RECONCILIATION_REVIEW_DESIGN.md) · [Review package format](MODEL_RECONCILIATION_REVIEW_PACKAGE_FORMAT.md)

## Semantic and reference indexes

`SemanticModel.index` is a computed signal over the current loaded snapshot. It traverses source-backed JSON rows to collect identity occurrences, then applies explicit rules for references. The indexes rebuild on successful replacement and clear when the model closes. A failed import keeps the existing snapshot and indexes. Element and reference records retain source offsets, and incoming and outgoing queries use those occurrence identities. The Reference Explorer holds only filters and selection state.

Semantic links are scoped by the target category and current or historical context. Provenance records have their own classifications. The Reference Explorer summary counts identity occurrences and well-formed semantic references. Its recognized total is the sum of resolved, unresolved and ambiguous references. Evidence, artifacts, lineage, external resources and unsupported candidates appear in details and diagnostics. See [Semantic model analysis](SEMANTIC_MODEL_ANALYSIS.md) and [Reference analysis](REFERENCE_ANALYSIS.md).

Model Explorer links carry the source offset and the store's in-memory import revision. These parameters allow the selected occurrence to be opened even when the JSON path is shared. A stale revision cannot select a node in a replacement model. Status, file size and element labels are formatted for presentation. The underlying JSON tree and raw source remain unchanged.

## Dependency graph

`projectDependencies` derives occurrence-keyed adjacency lists from `SemanticModel.index`. `focusDependencies` applies cycle-safe, bounded traversal and filters to build the visible graph. The Angular graph page owns focus, filters, expansion roots and selection for the active revision. Its canvas component owns the library instance, layout and camera. The two dependency routes and Model Explorer exchange revision-checked offsets. Traversal reports reference reachability from the existing index. See [Dependency graph design](DEPENDENCY_GRAPH_DESIGN.md).

## Change impact analysis

The third Dependencies view keeps a transient proposal and result keyed to the loaded revision. The impact engine reuses the Semantic Index, shared scoped reference resolver, dependency projection, breadth-first path records and canvas renderer. For a rename or removal it builds a hypothetical set of identities for the affected identifier buckets, leaving declarations and the original snapshot intact. It reports before-and-after resolution separately from reachable review candidates and declared verification outcomes.

The impact graph shows original declared links with annotations for the proposal, integrity findings, and direct and indirect candidates. Bounds and unresolved or unsupported declarations are reported with the results. Follow-up links carry the same revision and source offsets used by the existing inspectors. See [Change impact analysis design](CHANGE_IMPACT_ANALYSIS_DESIGN.md).

## Controlled editing and revisions

Controlled Model Editing derives a temporary candidate from source offsets and reuses the Impact Analysis engine and both indexes. The original snapshot remains preserved in the central store. Candidate validation reparses the actual document, builds temporary indexes and checks individual mapped references and targets before approval. Commit atomically updates the active snapshot and history. Undo and redo restore complete snapshots. All snapshot changes advance the in-memory epoch for offset links, computed views and transient proposals.

Studio revision IDs track session history independently of the model's declared version. Model Explorer can download the exact active working revision through a local browser download. See [Controlled model editing design](CONTROLLED_MODEL_EDITING_DESIGN.md).

## Controlled model adoption

`AdoptionStore` owns the independently verified review context and an adoption proposal bound to the exact candidate and current Model Store epoch and import generation. It reuses reconciliation validation and structural comparison, checks operative assessments, and requires separate issue acknowledgment, replacement authorization when applicable and developer authorization. The guarded `ModelStore` transaction appends or initializes a working snapshot together with its immutable adoption record. The normal active model and revision signals continue to drive model and semantic inspectors.

Undo and redo restore the adoption record associated with the selected revision. The active adopted revision supplies exact download bytes through a separate export approval. The model JSON keeps the candidate status, and lifecycle and complete review context remain attached to its revision. [Adoption design](MODEL_ADOPTION_DESIGN.md) · [Adoption package format](MODEL_ADOPTION_PACKAGE_FORMAT.md)

## Project Workspace and persistence

`ProjectWorkspaceStore` coordinates a versioned local project package through the `PROJECT_PERSISTENCE` provider. It retains project metadata and the last verified snapshot for change detection. The active model, all revision snapshots and the Redo path stay in `ModelStore`. The portable JSON provider stores each exact byte payload once by SHA-256 and validates the package independently before any model replacement. Restoration installs the complete history and advances only the in-memory epoch. The same model signals drive inspection, indexing, editing and impact analysis.

Revision provenance includes the exact reconciliation review, request and response for each adopted snapshot. The restore boundary reuses the adoption validators and clears transient approvals and prior workspace inputs. Source reports are reattached separately through Analysis Explorer. [Project design](PROJECT_WORKSPACE_DESIGN.md) · [Project format](PROJECT_PACKAGE_FORMAT.md)

## Semantic Feature Designer and model evolution

Feature Designer reads the active model through the shared semantic index and uses the existing Change Impact engine. Its session coordinator holds the draft, impact, review and authorization state. A project-bound evolution request identifies the adopted parent by project, revision and byte digests. It reuses the Developer Intent history validator for a single explicit successor. An internal deterministic provider changes only the authorized rule declaration and adds the successor. The reconciliation review layer validates the deterministic response and applies the same model comparison, trace and protected context checks as the original workflow.

The final adoption uses the shared proposal preparation and Model Store transaction. During project restore, each evolution request resolves the already validated parent adoption and is checked against its exact model, review and project identity. This adds an evolution request envelope and preserves the existing project file format. [Feature Designer design and evolution contract](SEMANTIC_FEATURE_DESIGNER.md)

## Visual workflow design

Workflow Designer projects the active model's `behaviourModel.workflows` into an interactive diagram and an accessible list. Legacy order, exceptions and source evidence remain attached to their original declarations. Target nodes, transitions, rule associations and governing decision references are model declarations. Cytoscape owns temporary diagram positions and the camera. The semantic index resolves model references and the Change Impact engine traverses from the associated business rules.

The workflow draft uses the existing evolution coordinator for approval, deterministic reconciliation, independent candidate review and guarded adoption. The target workflow provider appends the new declaration and its approved decision to the exact adopted baseline. Project restore validates the provider output and preserved provenance through the same revision and artifact mechanisms as requirement evolution. [Workflow model contract](VISUAL_WORKFLOW_DESIGNER.md)

## Business Requests and Change Planning

The project coordinator owns project-scoped planning records alongside the semantic session. Business Requests resolves the open feature, typed current references and evidence from the live model. It uses the existing semantic index, dependency projection and bounded Change Impact traversal. Computed impact candidates are read-time projections. Only identifiers and developer-authored analysis travel in the planning extension.

A planning handoff captures the project, feature, baseline revision, live model epoch, request modification timestamp and stable request, plan and item identities. Feature Designer and Workflow Designer use their existing draft, explicit intent approval, deterministic candidate generation, review and controlled adoption mechanisms. An optional origin in a linked evolution request binds the three planning IDs to that reviewed operation. Successful adoption supplies the only result link. Undo, Redo or revision replacement invalidates pending analysis. [Planning contract and scope](BUSINESS_REQUESTS.md)

## Statistics definitions

| Metric | Calculation |
| --- | --- |
| Top-level sections | One per property occurrence directly under the root, including metadata and unfamiliar keys |
| Objects | One per JSON object value, including the root and objects inside arrays |
| Arrays | One per JSON array value at any depth |
| Identifiable objects | One per object with a direct `id` or `originalId` containing a number or a non-blank string. Counts objects even when IDs repeat |
| Values per section | One for the property's value itself, plus one per descendant value. Property names are excluded. Objects, arrays, strings, numbers, booleans and null each count as values |
| Objects by status | One per object with a direct non-blank string `status`, including the root if applicable. Uses the first such value in source order for repeated status keys. Groups by exact text, preserving case and whitespace |

## Verification

The Angular CLI test target uses Vitest with jsdom. Tests cover the shell, routes, Home content, the signal store, parsing and validation, hierarchy, statistics, semantic indexing, scoped resolution, graph traversal, and hypothetical impact outcomes and navigation. Automated model tests use synthetic JSON. Chrome checks exercise both graph views with the supplied reference.
