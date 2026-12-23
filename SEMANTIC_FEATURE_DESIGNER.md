# Semantic Feature Designer

Feature Designer presents the existing JFramework working model through its use cases, concepts, behaviour, business rules, contracts, developer intent and verification declarations. It uses the shared semantic index and links to the original occurrences in Model Explorer, Reference Explorer, Dependency Graph and Change Impact Analysis. It stores a temporary proposal and review in the Feature Designer workflow. Model Store owns the working model and revision history.

## Iterative evolution boundary

The original Developer Intent and Reconciliation contracts start with a Candidate Review Package. The original model's evidence and decisions remain valid context for an evolved model, while the initial candidate is no longer the correct comparison baseline. The MVP 12 request format ties that baseline to a pointer inside the initial candidate response. Editing the embedded artifact would invalidate its checksums and change its meaning.

MVP 16 adds an independently versioned `jframework-model-evolution-request` 0.1 envelope for the in-project workflow. Its `base` references the active project, revision, exact model SHA-256, adoption ID and review SHA-256. The request names one proposed replacement statement, its rationale and existing scope, the exact rule pointer, the prior governing decision and revision, the successor approval events and the operative decision. The request ID uses the existing reconciliation identity calculation with the evolution manifest digest and provider identifier. Neither the old request nor the Candidate Review Package is regenerated.

An evolution request resolves its baseline and trusted inherited context from the associated project's previously validated adoption record. The original source trace locators are resolved on that adopted baseline. The usual reconciliation analysis still checks historical source facts, original scope, trace coverage, request association, decision revisions and verification declarations. Only the successor is operative for the new result. Prior approved decisions remain available for interpreting existing model links and historical evidence requests.

The deterministic provider produces a standard reconciliation result with its provider explicitly declared. Its candidate retains every unrelated byte of the base model. The provider replaces one statement string, updates its governing decision ID and revision, and appends the approved successor decision. The successor relates to the prior decision through `relatedDecisionIds`. The request also retains the precise prior governing revision. No historical decision, source evidence, scope declaration or verification scenario is rewritten. The response carries the exact preceding unresolved question and evidence request values and supplies trace pointers for every modification. Prior unresolved issue notes carry forward in the new review.

## Authorization and persistence

| Boundary | Required action and result |
| --- | --- |
| Proposal and impact | Author a complete statement and rationale, confirm the read-only scope from the selected rule, and run the shared Change Impact engine. A rule without a declared scope is unsupported. |
| Developer intent | Approve the exact draft. The existing decision history validator checks a new successor's creation, edit and approval. The edited snapshot copies the rule's exact scope into the successor's `scopeTarget` before approval. This records the scope of the statement replacement within the existing declaration. |
| Reconciliation and review | Prepare the deterministic candidate, inspect differences and traceability, explicitly assess the operative decision as **Accepted**, and accept the candidate review. Direct, indirect and other verification scenarios retain their declared status and existing governing decisions. Developer verification assessments and notes remain independent and are saved with the adopted review. |
| Adoption | Acknowledge outstanding issues and explicitly authorize replacement. Model Store verifies the current model epoch, exact adopted project baseline and validated candidate, then appends one working revision. |
| Persistence | Save the project. Its existing artifact table keeps the exact request, response and review bytes for each adopted revision. Restore validates ancestors before descendants and independently checks the deterministic response against the original request and project baseline. |

Review acceptance and adoption authorization establish no model approval, implementation readiness or verification execution. A working revision change, including Undo followed by Redo, invalidates a prepared cycle. Discarding a draft or candidate leaves the current model and revision history intact. Drafts and pending approvals stay session-local.

The project container remains format 0.1. Studio v0.16.0 opens existing v0.15.0 project packages. A project with an evolution record requires a Studio version that understands the request envelope. Project import restores the exact lineage and validates previously exported evolution requests with an empty successor `scopeTarget` against their original manifest and request identity. A saved evolution remains associated with its original project identity.

## Supported scope

The provider requires an adopted working revision, an unambiguous developer-intent business rule, a prior approved Change decision and an exact match to the rule's existing scope. It refuses to modify source facts or broaden scope. It applies the supplied text verbatim and cannot determine whether that text semantically changes other requirements. Reviewers must assess the business meaning and decide whether verification scenarios need revision. Changes outside this operation require a separate developer-led reconciliation workflow. The existing external request and response workflow keeps its original contract and remains available.
