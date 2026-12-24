# Business requests and semantic change planning

## Information contract

Business Requests belongs to the open Studio project. The semantic model owns features, rules, workflows, activities, contracts, decisions, references and verification declarations. Studio stores the developer's analysis and intentions in the project snapshot. It resolves declaration names, statements, scenario descriptions, declared status, governing revisions and evidence from the working model when the workspace is displayed.

| Record | Stored information |
| --- | --- |
| Business request | Stable BRQ UUID, title, description, business rationale, affected feature identifiers, UTC creation and modification times, explicit lifecycle status and solution assessment |
| Change plan | Stable PLAN UUID, parent request by containment, active feature, analysis revision ID and timestamp, review flag, objective, questions, required decisions, research needs, selected typed references and ordered items |
| Change plan item | Stable ITEM UUID, operation, existing target reference where applicable, proposal, rationale, solution assessment, dependencies by sibling item ID, planning status and optional adopted result |
| Investigation | Solution assessment, unresolved technical question, relevant constraints, supplied evidence, required decision and research status |

A business request has one optional plan for the project's active feature. Studio currently has one working feature per model. The selected feature comes from the declared feature scope or metadata. Unbound requests can be drafted in an empty project. A plan requires an active working revision and matching declared feature. The project keeps multiple requests. Request and item forms have explicit Save controls. Lead notes and selected references update the session immediately. **Save Project** validates and downloads the portable snapshot. Navigation leaves unsaved form inputs behind.

Selectors use the category and identifier of a unique current declaration. Historical, missing and ambiguous occurrences never silently become new targets. Additions describe proposed target declarations without fabricating a current element ID. Associated references, constraints and proposed change text are distinct. The same change plan can contain items with different levels of uncertainty.

## Explicit request lifecycle

| From | Permitted destinations |
| --- | --- |
| Draft | Under analysis, Closed |
| Under analysis | Requires clarification, Requires technical research, Ready for semantic design, Closed |
| Requires clarification | Under analysis, Requires technical research, Closed |
| Requires technical research | Under analysis, Requires clarification, Closed |
| Ready for semantic design | Under analysis, In semantic design, Closed |
| In semantic design | Under analysis, Closed |
| Closed | Under analysis |

The developer explicitly changes status. **Ready for semantic design** and **In semantic design** require current analysis and at least one active known-solution proposal. **Closed** is an administrative decision and can be reopened for analysis. Each item separately records Proposed, Under review, Deferred or Withdrawn. Adoption history has its own verified result. A status never certifies implementation, functional test execution or production approval.

A request or item can have a **Known solution**, **Requires clarification** or **Requires technical research** assessment. Research moves through Not started, In progress, Awaiting evidence and Findings recorded at the developer's discretion. Recording findings keeps the unresolved assessment until the developer explicitly chooses a known solution. Research notes are human declarations. Studio does not interpret business prose, conduct research, choose a database, approve an architecture or contact AI providers.

## How to read analysis

- **Developer-selected elements** and item targets are the explicit starting points. Nearby constraints are current rule declarations whose applicability needs inspection.
- **Declared relationships** come from the Semantic Index and show declared reference properties and resolution outcomes. Evidence uses the existing artifact and range resolver. A declared locator becomes navigable when the associated analysis artifact can be verified.
- **Computed structural dependencies** use existing Dependency Graph projections and Change Impact traversal. Paths are limited to the engine's default two hops, 40 nodes and 80 edges per starting point. Traversal limits and unresolved information appear separately.
- **Unconfirmed functional impact** identifies review candidates. The developer determines relevance and coverage. A resolved relationship establishes only that the model declares the link.

## Semantic handoff

| Operation | Integration |
| --- | --- |
| Modify existing business rule | Focus the selected developer-intent rule in Feature Designer. Prefill the proposed complete statement and rationale. The existing provider checks exact scope and approved governance. |
| Add target workflow | Start an editable Workflow Designer draft with the proposed description, rationale and applicable selected business rules. The developer names, authors and validates its control flow. |
| Add business rule, modify existing target workflow, review conceptual model or external contract, review verification scenario, resolve technical decision | Retain the operation as pending. Open matching declarations or the available review workspaces with the originating IDs. |

A linked designer requires an adopted working base, the request in a design-ready or design state, a known solution for this item, resolved references and an active item. Dependencies cannot form cycles. A prerequisite must have an adopted result on the current ancestry path. A pending manual review has no automatic completion signal. The developer reviews dependency changes explicitly.

The planning trail carries request, plan and item identities through contextual navigation. Change Impact Analysis focuses an existing declaration, using a selected starting point when an addition has no target yet. Functional Verification is inspected through Feature Designer. Developer Intent retains its original standalone artifact prerequisites. The linked designer uses the existing intent, reconciliation, review and adoption sequence. It never approves or adopts merely by opening a draft.

## Revision awareness and provenance

The analysis belongs to one project, feature and revision. A model change, Undo or Redo marks analysis for explicit review, even on a return to the same revision. Review the current declarations, repair missing references or incompatible targets, then use **Revalidate against active revision**. Confirmation rebinds the analysis and returns the request to Under analysis. Existing adopted-item history is retained.

A linked draft checks the project ID, revision epoch, request modification time, plan and item membership, feature and target before evolution. A changed context invalidates pending approval. The optional origin IDs are bound into the evolution request and its existing identity. The working model changes only through controlled adoption. A successful transaction supplies the adopted revision, model element, operative decision and review provenance. Revision History links back to the originating plan item. Undo retains the historical result and distinguishes records outside the active history path. Issuing, editing, declining or discarding a draft produces no resulting revision link.

Portable project format 0.1 uses an optional [planning extension](PROJECT_PACKAGE_FORMAT.md#optional-planning-extension). Studio v0.18.0 opens older snapshots without the extension. Older strict readers require an upgrade for snapshots containing planning or a linked evolution. Developer acceptance is separate from semantic approval and functional verification.
