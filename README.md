# JFramework Studio

**Understand. Model. Transform. Evolve.**

JFramework Studio v0.25.0 is an Angular application for a language-independent, model-driven approach to software development, modernization and complexity management. It includes business request analysis and semantic change planning, visual workflow design, semantic feature inspection and controlled requirement evolution, portable project persistence, model inspection and revision history, analysis evidence and packaging, reference and dependency inspection, change impact analysis, AI request preparation, isolated model review, and developer intent.

## Stage one complete

MVP 25 completes the first development stage of JFramework Studio. The controlled development lifecycle connects Source Analysis → Semantic Model → Visual System Explorer → Visual Component Designer → Implementation Specification → Design Handoff → Implementation Review → Implementation Feedback → Controlled Model Evolution.

Studio keeps agent-reported evidence separate from independently verified evidence. It does not execute target application tests. Adoption covers only explicitly authorized, evidence-bound technical findings supported by the current contract. Full automatic source-model synchronization remains unavailable. Roslyn integration and real-world development validation belong to the next stage.

## Implementation Review

**MVP 25 · Implementation Feedback & Controlled Model Evolution** passed developer acceptance, including IMP-002 and explicit adoption. Open Implementation Review, select the exact accepted result and follow Implementation Feedback. Compare the report with a separate local analysis, review the proposed findings and explicitly authorize a single revision. Report acceptance does not verify application behavior. See the [walkthrough](MVP_25_MANUAL_ACCEPTANCE.md) and [analysis and persistence contract](IMPLEMENTATION_FEEDBACK.md).

Developer acceptance for MVP 24 is complete. All three [stabilization checks](MVP_24_MANUAL_ACCEPTANCE.md) passed and IMP-001 is closed. Studio blocks acceptance when mandatory checks fail, records an eligible developer decision for the exact submission, and preserves earlier decisions as history.

Open **Design Handoff → Implementation Review** on a saved request. For a current authorized implementation, download the bound response template and provide it alongside the unchanged handoff. Import a sanitized copy of the agent's result, compare every requirement and expected scenario with the reported changes and evidence, then record a developer assessment. **Save Project** carries the original report bytes, attempts and review history to another browser.

A successful report is an agent claim. Review acceptance covers the selected result and recorded scope. Only the original implementation specification can authorize work. The workspace never executes evidence or updates scenario execution, adoption or deployment state.

[Result contract and agent instructions](IMPLEMENTATION_RESULT_FORMAT.md) · [Fictional JSON example](implementation-result.example.json) · [Five acceptance groups](MVP_24_MANUAL_ACCEPTANCE.md)

## Design-to-Implementation Handoff

Open Visual System Explorer → Design Mode → Design Handoff on a saved proposal. Preview clarification JSON for unresolved designs. For implementation, approve the exact design and use Implementation Specification to prepare, review and explicitly authorize its scope. Inspect the JSON before exporting and save the project to carry its history to another browser. Studio does not send the file to an agent.

Developer acceptance is complete for all five original MVP 23 groups and both IMP-001 checks. The developer independently verified the format 0.2 JSON against R4 and confirmed the same context in the expanded live declarations. New 0.2 previews and JSON include scoped findings, workflow descriptions, declared order and separate exception context. Check the filter notice and any [redacted] lines before sharing. Open a saved 0.1 entry for its original bytes or prepare a fresh request for the expanded context.

[Architecture and request format](DESIGN_HANDOFF.md) · [Five acceptance groups](MVP_23_MANUAL_ACCEPTANCE.md)

## Prerequisites

Use Node.js 24.15 or later in the 24.x line and npm 11. The project was developed with Node.js 24.24.0 and npm 11.21.3. Angular CLI is installed with the project dependencies.

## Install and run

```sh
npm ci
npm start
```

Open [the local app](http://localhost:4200). The development server reloads when application files change.

## Propose a component design

Explorer shows the number of saved designs for this feature next to **Design Mode**. Under **Saved designs**, check the objective, revision, latest saved version and review disposition. Current revision requires a matching project, feature, revision and model digest. An earlier review stays with its original version. Saved proposals stay outside the authoritative index.

On the accepted R4 export, expect **Design Mode (1)** and **Clarification needed · v1**. **MVP 22 received final developer acceptance.** All five original groups and [both stabilization scenarios (S1 and S2)](MVP_22_MANUAL_ACCEPTANCE.md#final-stabilization) passed. The developer reproduced the review digest independently.

Proposed nodes use their names on the canvas. Select the node to see the stable identifier in Properties. For a reproducible check of the reviewed version, see the [exact review digest contract and independent example](VISUAL_DESIGN_DRAFT_CONTRACT.md#reviewed-content-digest--imp-003).

Open a project with an identified feature. In **Visual System Explorer**, select a declaration and choose **Design Mode**. Studio reuses the project, feature, working revision and declaration catalogue. Enter an objective and add a component. Review its references, then pick both endpoints on the canvas or use the selectors. Choose the relationship meaning explicitly. Amber dashed items belong to the proposal.

Switch between **Current model** and **With proposals**. Use **Impact** to compare explicit references with computed neighbours. **Save draft** creates a version in the open workspace. **Save Project** downloads the versions and their review history. Save before leaving the workspace. A design approval applies only to the reviewed content and base. It grants no implementation authority.

[Designer guide and scope](VISUAL_COMPONENT_DESIGNER.md) · [Draft and storage contract](VISUAL_DESIGN_DRAFT_CONTRACT.md) · [Five manual checks](MVP_22_MANUAL_ACCEPTANCE.md)

## Explore the working model

MVP 21 passed all five developer acceptance groups. The developer also accepted search focus, exact ID matching and relationship connectors, including circular endpoints on undirected and grouping links. Advanced routing, adaptive layouts, connector distribution and further visual refinements remain future work.

Open a project and select **Visual System Explorer** in Project Workspace. Check the working revision and scope, then choose a category or search by ID, name or description. Select a card to inspect it. Choose **Explore** to change scope. Zoom changes the drawing scale. Parent and breadcrumbs return to earlier scopes.

Search matches parts of IDs, names, descriptions, categories and paths. Check **Exact ID** to match a complete declaration ID, ignoring case and surrounding spaces. The scope stays visible for context. Searching or resetting clears the highlight. Select a node or link to focus it, then use Parent to recover the earlier search, filters, selection and viewport.

On directed links, the filled square marks the source and the arrowhead points to the target. Dotted visual groups and undirected paths have a small circle at each endpoint. Select a group link to reveal its label.

Use perspectives to narrow the feature, then switch individual categories and relationship types. Inside an element, follow incoming and outgoing references or enable indirect paths. Select a link to inspect its endpoints, origin and resolution. Category groups are visual aids. Verification links describe coverage and cannot establish execution. The Explorer is read-only and its view state stays in memory.

See the [design](VISUAL_SYSTEM_EXPLORER_DESIGN.md) and [five manual acceptance groups](MVP_21_MANUAL_ACCEPTANCE.md).

## Save and resume a project

1. Open **Projects → New Project**. Create an empty project or choose **Create from Working Model** to retain the current model and revision history.
2. Select **Save Project** to validate and request a download of the portable JSON package. The workspace reports the last snapshot's revision state and size.
3. Use **Open Project** to validate and restore the package in another Studio session. The active revision, Undo and Redo state and recorded adoption provenance are restored together.
4. Reattach a source analysis report separately in **Analysis Explorer** when needed. The project keeps the declared checksum and embedded review evidence.

Project packages are local files. Keep the downloaded file to resume in a new session. [Project Workspace design](PROJECT_WORKSPACE_DESIGN.md) · [Project package format](PROJECT_PACKAGE_FORMAT.md)

## Analyze a business request

1. Open a project and choose **Business Requests → New Business Request**. Record the title, description and business rationale. Confirm the affected feature from the active model and select the solution assessment.
2. **Save Request** records the request in the project session. Choose **Under analysis**, click **Change Status**, then select **Prepare Change Plan**.
3. Choose **Select elements** and search by ID, category or declaration. Review declared links, structural paths, existing constraints, evidence and candidate verification scenarios. Record remaining questions, decisions and research needs.
4. Use **Add Plan Item** to describe a proposed operation, its target when applicable, dependencies and technical uncertainties. Save each item. Unsupported operations remain pending.
5. For eligible items, explicitly move the request to **Ready for semantic design** and open the linked draft in Feature Designer or Workflow Designer. Each prerequisite must have an adopted result on the active revision path. An unresolved dependency keeps the linked draft blocked. Existing approval, review and adoption steps apply.
6. After a working revision change, review the active declarations and revalidate the analysis before another linked design.
7. Use **Save Project** to download the project with its planning records. Reopen it through **Projects** to resume. Recording a plan leaves model history untouched.

[Planning contract and lifecycle](BUSINESS_REQUESTS.md) · [Developer acceptance results and guide](IMPLEMENTATION_REPORT.md#mvp-18-manual-acceptance)

## Prepare an implementation specification

Open **Implementation Specification** from Projects, Business Requests or a saved plan item. Choose an item, a group with prerequisites, or a model boundary. Review the derived requirements, governing decisions, recommendations, assumptions and proposed verification. Enter only missing scope information, then prepare a draft. Use its source links to resolve blocked conditions.

Draft JSON is for clarification and research. A current, structurally complete version needs a recorded developer review and a separate authorization before Studio will export it for implementation. Save Project to keep history and export evidence. Verify execution separately.

The change-item labels toggle their checkboxes. **Select all** and **Deselect all** update the direct count. Prerequisites follow the items that need them. Readiness groups retain each source and severity. A mandatory logging restriction still applies at its declared boundary even when its readiness reminder is advisory.

Verify downloaded file bytes and record digests locally with [the offline verifier](MVP/20/verify-digests.mjs). Use the matching saved project for a planning-bound scope and its export receipt. [Exact byte rules and worked examples](IMPLEMENTATION_SPECIFICATION.md#independent-digest-verification--format-01).

[Manual acceptance and JSON contract](IMPLEMENTATION_SPECIFICATION.md) · [Example draft](MVP/20/example.draft.json) · [Isolated authorization fixture](MVP/20/positive.jframework-project.json)

## Compare solution designs

Open **Business Requests** and choose **Solution Designer** from a saved plan or item. Prepare a local model snapshot, inspect the scope and export a request for offline analysis. Import one or more matching responses or enter a developer solution. Record your reasoning on an option, then explicitly incorporate a preference to link it to the plan. Save the project to carry the review to another session.

MVP 19 passed all five developer acceptance groups, 285 automated tests and the v0.19.0 production build. Cross-browser restoration preserved the external AI exchange, developer review and plan link. R4 stayed active with all four revisions, the original 13 artifacts and MVP 18 planning data unchanged.

[Final acceptance and integrity results](IMPLEMENTATION_REPORT.md#developer-acceptance-and-independent-project-verification) · [Contract and manual acceptance](SOLUTION_DESIGN.md) · [Synthetic comparison](MVP/19/synthetic-response.json)

## Design a target workflow

1. Open a project at an adopted working revision. In **Workflow Designer**, select a workflow to inspect its activities, declared control flow and references.
2. Select **New Target Workflow**, name the workflow, enter a rationale and associate the applicable business rules. Add and connect Start, Activity, Decision and End elements. Label each decision branch.
3. Validate the structure and run impact analysis. Approve the intent, prepare the candidate and inspect the traced changes and verification context.
4. Accept the candidate review, acknowledge outstanding issues, authorize replacement and adopt the working revision. Select **Save Project** to preserve its history and provenance.

Dashed arrows show the declared order of legacy activities. Solid arrows show explicit workflow transitions. Use **Fit to view**, **Expand Canvas** or **Full Screen** to inspect the diagram. **Go to Inspector** opens and focuses the inspector while keeping the current selection.

[Workflow model contract and limitations](VISUAL_WORKFLOW_DESIGNER.md)

## Evolve a business requirement

1. Open a project at an adopted working revision. In **Feature Designer**, open **Business rules** and select a developer-intent rule.
2. Select **Propose Requirement Change** and enter a complete replacement statement and rationale. Confirm the read-only scope from the selected rule. Run **Analyze Impact** and inspect the references and verification candidates before approving developer intent.
3. Prepare the reconciled candidate, inspect its changes and traceability, and assess the operative decision. Accept the candidate review when satisfied.
4. Acknowledge outstanding issues, authorize replacement and adopt the candidate as a working revision. Select **Save Project** to keep the new revision and its provenance.

The deterministic provider applies only the supported replacement. Related verification scenarios remain available for developer review. [Feature Designer design and supported scope](SEMANTIC_FEATURE_DESIGNER.md)

## Inspect a local model

1. Open **Model Explorer** and choose **Import model** to select a UTF-8 JSON file.
2. Use **Overview** for available metadata, **Explorer** to search and inspect nodes, **Statistics** for structural counts, and **Raw JSON** to read or copy the original text.
3. Open **Dependencies** to search and filter indexed elements and inspect outgoing and incoming references. Use **Open target** to follow a resolved relationship or **Open in Model Explorer** to see its source JSON node.
4. Open **Dependency Graph** and choose a focus element. Use direction, depth and filters to explore its declared references. Select nodes and arrows on the canvas or use **Select visible nodes and edges**.
5. Open **Change Impact Analysis**, select an occurrence and enter a proposal. Choose **Analyze Impact** to review hypothetical reference resolution, related elements, the Impact Graph and verification candidates.
6. Open **Controlled Model Editing** in Model Explorer to prepare, analyze, preview, validate, approve and commit a transaction. **History** shows the working revisions and supports undo and redo.
7. Use **Export Working JSON** to download the active revision under a new filename. Use **Save Project** to retain the full revision history across sessions.
8. Use **Import another model** to replace the open file or **Close model** to clear it. Studio asks for confirmation when the active revision has unexported changes. A failed replacement leaves the current model open.

Studio reads the file into browser memory for the current page lifecycle. It makes no upload and writes no browser storage. Open a saved project package to resume after reloading or closing the page. Import checks JSON syntax and basic structure. Warnings allow inspection of unfamiliar sections.

## Inspect analysis evidence

Open **Analysis** and select **Import TXT report** to load the analyzer result. The overview shows the original byte checksum and compares it with the open model's declared baseline. Use **Structure** to browse headings, or **Evidence** and **Raw Analysis** to jump to lines, search and copy a range or locator. In Model Explorer, **Declared evidence** links open a range when the report matches the declared baseline checksum. The report stays in memory for the page session.

## Build a feature evidence package

1. Open **Analysis → Feature Evidence Package** and define the scope. You can start with an empty draft without loading a model. If a model is open, you can explicitly copy supported values into empty fields.
2. In **Analysis Explorer**, add headings, search results or selected line ranges to the package. Return to **Evidence Selection** to review original ranges, record selection reasons and inspect overlap.
3. Use **Review and Export** to validate the draft and prepare the inspectable preview. Review the content blocks, approve the package and download the versioned JSON.

The package and report stay in the page session until you close it. Reopen the original report if its evidence becomes unavailable. [Feature scope design](FEATURE_SCOPE_DESIGN.md) · [Evidence package builder design](EVIDENCE_PACKAGE_BUILDER_DESIGN.md) · [Evidence package format](EVIDENCE_PACKAGE_FORMAT.md)

## Prepare a model generation request

1. In **AI Workspace → Input**, import a version 0.1 Feature Evidence Package or use the package already approved in the current session. A model and Analysis report are optional.
2. In **Generation Configuration**, review the declared feature scope and enter any additional instructions.
3. In **Request Preview**, prepare the request and inspect the instructions, profile, mapped evidence, response contract and exact JSON size. Use the block viewer to read selected original report lines.
4. In **Review and Export**, review the sensitivity notice and approve the prepared request to enable full JSON copy and local download. Input and configuration changes require a fresh approval.

The exported JSON supplies a provider-independent request for a candidate model. Studio prepares the artifact locally. The developer controls any external sharing. [AI Workspace design](AI_WORKSPACE_DESIGN.md) · [Request format](MODEL_GENERATION_REQUEST_FORMAT.md) · [Model Generation Profile](MODEL_GENERATION_PROFILE.md) · [Response contract](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)

## Review a generated model candidate

1. In **AI Workspace → Model Candidate Review**, import the version 0.1 request and response, or use the approved session request with the corresponding response file.
2. Inspect the provisional candidate, validation findings and mapped original evidence. An open Analysis report is optional. When an exact report match is verified, an evidence record can open its source range in Analysis Explorer.
3. Record assessments and request follow-ups, then accept the response for further review to enable the two local downloads. The standalone JSON retains the candidate status. The complete package retains the response and context needed for envelope traces.

The working model and its revision history remain independent from Candidate Review. [Review design](AI_RESPONSE_REVIEW_DESIGN.md) · [Traceability validation](EVIDENCE_TRACEABILITY_VALIDATION.md) · [Review package format](CANDIDATE_REVIEW_PACKAGE_FORMAT.md)

## Record developer intent

1. In **Developer Intent → Input**, import a version 0.1 Candidate Review Package or use the accepted session review.
2. Review original AI questions and the declared Feature Scope. Create decisions manually, from a question or from a selected candidate model value.
3. Give each decision a statement and rationale, add any relevant links, and approve decisions individually. **Constraints** uses the same approval process with a category and scope.
4. In **Review and Export**, review the unresolved items, prepare the Developer Intent Package, then approve the exact snapshot to enable local download.

The package records explicit developer intent for later reconciliation. The original review context, candidate and active model stay intact. [Workspace design](DEVELOPER_INTENT_WORKSPACE_DESIGN.md) · [Decision lifecycle](DEVELOPER_DECISION_LIFECYCLE.md) · [Intent package format](DEVELOPER_INTENT_PACKAGE_FORMAT.md)

## Prepare a reconciliation request

1. In **AI Workspace → Model Reconciliation Workspace**, import a version 0.1 Developer Intent Package or use the approved session export.
2. Inspect approved decision revisions, their explicit scope changes and supporting evidence. Review original unresolved questions and existing evidence-request tracking.
3. In **Request Preview**, enter any additional instructions and prepare the request. Approve the exact artifact in **Review and Export** to enable full JSON copy and local download.

The resulting request defines what an external agent may reconcile and keeps candidate review separate from model approval. Preparation stays local. [Reconciliation design](MODEL_RECONCILIATION_DESIGN.md) · [Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md) · [Response contract](MODEL_RECONCILIATION_RESPONSE_FORMAT.md)

## Review a reconciliation response

1. In **AI Workspace → Model Reconciliation Review**, import the version 0.1 request and response or use the approved session request.
2. Compare the original and reconciled models, inspect traceability and unresolved issues, and assess individual decision results and verification scenarios.
3. Accept the candidate for further development, prepare the package, and approve the exact exports to download candidate JSON and the complete review.

The comparison verifies structural changes and trace coverage. Semantic review remains a developer decision. The active working revision is independent of the reconciled candidate. [Review design and comparison rules](MODEL_RECONCILIATION_REVIEW_DESIGN.md) · [Review package format](MODEL_RECONCILIATION_REVIEW_PACKAGE_FORMAT.md)

## Adopt a reconciled working model

1. In **AI Workspace → Model Adoption Workspace**, import a version 0.1 reconciliation review package or use the approved session export. Every operative decision must have an Accepted developer assessment.
2. Prepare and inspect the adoption proposal, including its comparison with any eligible active model. Review the unresolved context.
3. Acknowledge outstanding issues and authorize the exact adoption. If replacing a working model, authorize replacement separately. **Adopt as working model** publishes the candidate in revision history.
4. Open **Export** to prepare and approve the exact adopted model and complete adoption package downloads.

The adopted JSON retains its candidate status. Working adoption preserves provenance and leaves final model approval and implementation readiness unestablished. [Adoption design](MODEL_ADOPTION_DESIGN.md) · [Adoption package format](MODEL_ADOPTION_PACKAGE_FORMAT.md)

## Build


```sh
npm run build
```

The production files are written to `dist/jframework-studio/browser/`. Configure a static host to serve `index.html` for client-side routes such as `/model-explorer`.

## Test

```sh
npm test -- --watch=false
```

The Angular test target runs Vitest with jsdom. Omit `-- --watch=false` for watch mode in an interactive terminal.

See [Architecture](ARCHITECTURE.md) for state and statistics, [Model structure analysis](MODEL_STRUCTURE_ANALYSIS.md) for the reference shape, [Semantic model analysis](SEMANTIC_MODEL_ANALYSIS.md) for identity and categories, [Reference analysis](REFERENCE_ANALYSIS.md) for resolution, [Dependency graph design](DEPENDENCY_GRAPH_DESIGN.md) for graph rules, [Change impact analysis design](CHANGE_IMPACT_ANALYSIS_DESIGN.md) for proposal semantics, [Controlled model editing design](CONTROLLED_MODEL_EDITING_DESIGN.md) for transactions and export, and [Implementation report](IMPLEMENTATION_REPORT.md) for verification.

See [Analysis result format](ANALYSIS_RESULT_FORMAT.md) and [Analysis import design](ANALYSIS_IMPORT_DESIGN.md) for report recognition, identity checks and original evidence lookup.
