# JFramework project package 0.1

## MVP 25 · Implementation Feedback

Packages may include implementationFeedback. Each operation links an implementation result and its review to the request, local evidence and response by SHA-256. Restore validates the stored bytes and reconstructs the comparison before checking review and adoption provenance against the parent and child. Historical decisions retain their submitted values. Earlier packages may omit this section. See the [feedback contract](IMPLEMENTATION_FEEDBACK.md).

## MVP 24 · Implementation results

The optional `implementationResults` section is omitted when empty. Existing planning, revision, scenario, approval and request formats are unchanged. Handoffs 0.1 and 0.2 retain their existing purpose and byte contracts. Objects without this section open with empty attempt history.

- `version` is the string `0.1`. The ordered, nonempty `records` array contains {resultSha256, requestSha256, reviews}. Its order defines local submission order. A later attempt for the same request makes earlier attempts historical. Agent clocks never choose precedence.
- `resultSha256` addresses the exact accepted UTF-8 bytes in the existing Base64 table. Byte count and lowercase SHA-256 include original spaces, optional UTF-8 BOM, line endings and trailing whitespace. `requestSha256` must resolve to the original validated designHandoffs artifact. Studio reconstructs the report projection from its bytes rather than persisting a second semantic model.
- `reviews` is an ordered array. Every event records developer, timestamp, decision, rationale, findings, items, resultSha256, requestSha256 and specificationSha256. Every item contains requirement, decision and finding in the exact authorized list order. Decisions are Clarification needed, Changes requested, Review accepted or Rejected. Full acceptance requires accepted item assessments. Every new attempt starts with an empty review list.
- `historySha256` is lowercase SHA-256 over UTF-8 of `JSON.stringify(records, null, 2) + '\n'` in stored field order. The manifest itself and unrelated tables are outside this calculation. Verify each report independently by hashing the original byte array. A package digest checks local consistency. It cannot authenticate an agent or a typed developer identity.

The reader validates the artifact table, saved design versions, specification records and handoff history, then resolves and reparses each report with the same [contract](IMPLEMENTATION_RESULT_FORMAT.md) used for file import. It checks every history digest and event binding before checking for orphan artifacts and replacing the open project. Missing references, malformed content, unknown members, repeated identities or broken bindings abort the entire load. Save validates through the same reader. Staleness is recomputed from the working revision, design and current specification. An older valid grant is retained for inspection only when superseded. No review writes to the revision or verification history.

### MVP 23 optional designHandoffs

Omit the section when empty. Visual specifications carry scope.visual and content.visual with exact saved version and review references. Existing independent specification envelopes retain their encoding. Restore validates the portfolio and specification sources before handoff records and final artifact reachability. See [request and export-history digest contracts](DESIGN_HANDOFF.md).

A project is a UTF-8 JSON object with package type `jframework-project` and format version `0.1`. Its suggested filename is `<ProjectName>.jframework-project.json` with punctuation and whitespace made safe for a local filename. Studio's application version is recorded separately.

| Field | Contents |
| --- | --- |
| `packageType`, `formatVersion` | Portable package type and format version |
| `project` | Stable `PRJ-` UUID, name, optional description represented by an empty string when omitted, and creation timestamp |
| `snapshot` | UTC export timestamp and Studio application version |
| `model` | `active` revision ID or null, ordered `redo` child IDs, and all `revisions` in original ID order |
| `artifacts` | Array of original byte payloads identified by unique `sha256`, exact `byteSize` and canonical `base64` |

Each revision records its `id`, `parent`, UTC `timestamp`, original file metadata (`name`, `size`, `lastModified`), and `model` digest. Revision R1 is the original working snapshot, with a null parent. An empty project has a null active pointer and empty history and Redo. Every later revision names an earlier parent. Redo follows children from the active revision to the latest working revision. Branches abandoned by an edit or adoption remain in history.

An ordinary imported R1 has null `change` and `adoption` records. A controlled edit retains its existing change metadata, including transaction, operation, reason, changed locations and validation summary. An adopted revision has a null `change` and an `adoption` record with its ID, feature, review identity, historic authorization, previous and resulting revision identities, findings and timestamp. The original Model Store epoch used when preparing the adoption is retained as `preparedEpoch` to validate the existing adoption ID. The record references the exact reconciliation review, request and response by digest and original filename. Studio can prepare the existing adoption export from the reconstructed revision record under that workspace's separate export approval.

## Optional visual design history

Studio v0.22.0 can add a `visualDesigns` object with `version` equal to `0.1` and `sha256` identifying a UTF-8 portfolio artifact. The field is absent for projects without saved proposals. The artifact has its own identity and never occupies a model revision slot. Older input packages continue to open. Readers that strictly validate the older manifest can reject the optional field. See the [draft and persistence contract](VISUAL_DESIGN_DRAFT_CONTRACT.md) for validation, history and review binding.

## Exact bytes and validation

The optional `implementationSpecifications` array links a `record` digest and an ordered `files` list of download digests to the existing artifact table. Records contain bounded specification versions, scope and model references, assessments, signoffs and export receipts. Studio checks project identity, version order, scope and content hashes, review bindings, artifact references and reproducible export bytes before publishing the workspace. It recomputes current eligibility separately. Historical entries can outlive their originating revision. Projects created with Studio v0.15–0.19 may omit this extension. [Implementation Specification contract](IMPLEMENTATION_SPECIFICATION.md)

The optional `solutionDesigns` array requires planning records. Each entry contains an originating request reference, ordered response references, developer alternatives, review history and incorporated review identifiers. Each file reference resolves by SHA-256 in the same artifact table. The item link resolves through the origin in the immutable request. The reader validates these bindings before opening the project. Earlier projects omit this array. See [Solution Designer](SOLUTION_DESIGN.md).

Base64 applies only to original bytes, including BOM and line endings where present. The outer manifest is ordinary JSON. An artifact with the same digest is embedded once, even when multiple revisions reference it. Revisions and source links are resolved against the validated artifact table. Missing, duplicate, malformed and unreferenced artifact entries are rejected.

Studio reads the outer package with strict artifact parsing. Every model snapshot is parsed with the normal standalone model inspector. Restore validates metadata, revision identifiers, parents, active revision and Redo continuity, controlled edit record structure and adoption provenance before publishing state. An adopted snapshot must match the validated candidate bytes, exact governing decisions and parent identity. The existing reconciliation and adoption validators check all embedded review context. External analysis report bodies are omitted.

The checksum validates byte identity against a declared value. It provides no authentication of the developer or historic approval. The format does not replay edits, adopt a model, make approvals, run verification or establish readiness.

Studio v0.16.0 also uses the existing adoption artifact links for project-bound evolution requests. The restore validator resolves the request's adopted parent, project identity and exact base model bytes before validating the successor. The artifact table, revision record and project format version are unchanged. Studio v0.16.0 reads earlier project packages. Reopening an evolution record requires a Studio version that supports its request envelope. [Evolution contract](SEMANTIC_FEATURE_DESIGNER.md)

Studio v0.17.0 adds a deterministic target workflow provider to the evolution request envelope. A project with an adopted target workflow requires Studio v0.17.0 or a compatible later version. Earlier projects remain readable, and the outer project container and artifact links keep format 0.1. [Workflow model contract](VISUAL_WORKFLOW_DESIGNER.md)

## Optional planning extension

Studio v0.18.0 accepts the existing format 0.1 manifest and an optional top-level `planning` object. Earlier projects that contain no planning data retain the original shape when saved. Readers that strictly accept only the earlier manifest need v0.18.0 support to open a project with planning records.

| Property | Contract |
| --- | --- |
| `planning.version` | `0.1` |
| `planning.projectId` | Exact project metadata ID |
| `planning.requests` | Array of requests with stable IDs, explicit lifecycle, timestamps, investigation and optional plan. The plan holds the feature ID, revision ID and timestamp, revalidation flag, notes, declaration selectors and items. |

The extension records model references as category and identifier. The importer validates shapes, project binding, stable IDs, dates, status vocabularies, required targets, dependency membership and cycles. References resolve against the analysis revision. Stale analysis can retain unavailable historical references for developer review. A result must map to a verified historical adoption and the same request, plan and item IDs in that adoption's evolution request. Missing or fabricated result associations fail validation. Active revision and history validation still precede publication of any restored state.

A linked evolution request carries an optional `planning` origin with `requestId`, `planId` and `itemId` inside the request identity calculation. Earlier requests retain their original identities and exact bytes. Planning data participates in project dirty tracking and the validated snapshot transaction. A planning-only save keeps the project ID, active revision, history and original payload bytes intact. [Planning contract](BUSINESS_REQUESTS.md)

[Project Workspace design](PROJECT_WORKSPACE_DESIGN.md)
