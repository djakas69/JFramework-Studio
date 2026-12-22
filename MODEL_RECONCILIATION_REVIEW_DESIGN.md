# Model Reconciliation Review

MVP 13 adds **Model Reconciliation Review** under **AI Workspace**. It compares an immutable original candidate with an immutable reconciliation response and allows explicit acceptance for further developer review.

| View | Responsibility |
| --- | --- |
| Input | Load both version 0.1 artifacts or reuse the exact approved session request. Display loaded filenames, calculated digests and association. |
| Overview | Show independently calculated changes, trace and verification counts, and blocking versus manual-review findings. |
| Model Comparison | Search values by JSON Pointer, element ID or section, filter by change type, and inspect original and reconciled values. |
| Decision Reconciliation | Show every approved revision, its original statement and rationale, the agent outcome, calculated changes covered by that decision’s traces, and the developer assessment. |
| Change Traceability | Inspect mappings to original and reconciled values, decision revisions and embedded original evidence. |
| Unresolved Issues | Preserve original question state and notes, original evidence request tracking, agent reasons, conflicts and limitations. Record separate review notes. |
| Functional Verification | Inspect original and reconciled scenarios, references, declared status and developer review. |
| Review and Export | Accept the reconciled candidate for further development, prepare deterministic exports, then explicitly approve the exact preview. |

## Input and association

The importer reads strict UTF-8 JSON with duplicate-key rejection and calculates SHA-256 from the exact request and response bytes. It independently validates the request’s embedded intent, candidate review, operative revisions, referenced scope and unresolved context using MVP 09–12 validators. It recomputes the MVP 12 request ID using the declared intent digest and exact configuration, checks the remaining versioned request fields, and requires exact request ID association. Original nested digest declarations retain their provenance without being presented as original-byte verification.

Response validation checks the supported type, version, candidate JSON object and documented nested collections. The importer retains the whole raw response. Unsupported shapes, association errors and blocking findings prevent acceptance. Closing or replacing either input clears derived review state, acceptance and export approval. The shared import control shows the actual validated loaded filename and allows same-file re-import. It has no role in parsing or validation.

## Structural comparison

- Object properties correspond by key, independent of textual key order. JSON Pointer tokens escape `~` as `~0` and `/` as `~1`. Null, booleans and decoded strings compare by value. Numeric tokens compare by original spelling, so large numeric changes are visible and alternate spelling can appear as a structural edit.
- Sibling objects in arrays match by a unique non-blank string `id`, falling back to `originalId`. A stable-ID reorder retains correspondence and is recorded separately for manual order review. Identified additions and removals are reviewable units. Anonymous entries correspond by their relative positional order among anonymous entries. Duplicate sibling identities block acceptance and use positional comparison for inspection. Existing semantic index rules also diagnose duplicate IDs in the same category and current or historical scope.
- For newly added or removed anonymous containers the comparison expands to values, empty containers and identified elements. This prevents a trace for one child of a new section from covering unrelated siblings. Identified element summaries are inspection rows. They do not duplicate the effective change counts.
- Protected original feature scope, baseline and source metadata, native traceability, historical context and original source interpretation policy are checked structurally. Cited source values, recognized classified observations and existing native evidence links must stay intact. Original envelope evidence links must continue to point to their corresponding candidate values.

## Traceability and verification

A declared path covers an equal or descendant calculated path only at a JSON Pointer token boundary. For additions and modifications use the reconciled side. For removals use the original side. A child path cannot certify the entire changed parent. Matching original locations can supply source context without changing it. Both inputs are needed to distinguish calculated changes from agent claims.

The workspace checks each governing ID and revision against operative intent and resolves original evidence using validated selections, baseline checksums and inclusive original ranges. Untraced changes, empty trace matches, invalid locations, invalid approval references and protected edits block acceptance. A declared identifier change requires an independently removed old element and added new element, resolvable unique IDs, covering paths and supplied rationale. An unambiguous sibling replacement with identical non-identity fields is flagged if undocumented. More general semantic renames and potential scope conflicts require developer review.

Every original unresolved question must retain its wording, status and note. An indexed evidence request retains the original tracking status independently of agent wording. Known verification collections `functionalVerificationModel.scenarios` and `functionalVerificationModel.tests` display original and modified or added scenarios. Recognized model and decision references are validated. Declared verification status is shown separately from execution and developer assessment.

Decision and verification assessments, and unresolved issue notes, are held in memory beside the immutable artifacts. Changing them clears prior acceptance, the prepared preview and export approval. Valid paths and a developer’s acceptance do not establish technical completeness, model approval, executed tests or implementation readiness.

[Review package format](MODEL_RECONCILIATION_REVIEW_PACKAGE_FORMAT.md) · [Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md) · [Response contract](MODEL_RECONCILIATION_RESPONSE_FORMAT.md)
