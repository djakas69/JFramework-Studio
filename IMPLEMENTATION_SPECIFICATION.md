# Implementation Specification · Studio 0.20.0

## Manual acceptance

### Existing R4 project · draft only

1. Open a copy of the developer's MVP 19 project. Keep the original read-only. In Business Requests choose **Dedicated Login Audit Database**, then open **Implementation Specification** under **Resolve technical decision**. The initial selection should contain one item. Review the prerequisites. Select all four items to examine the complete plan, or open the plan-level link directly.
2. Choose **Prepare draft**. Confirm the working revision, business objective, feature, declaration paths, decision revisions, conditions and test statuses. Expand the model boundary and the reviewed design. ALT-001 is a preference with outstanding conditions. BR-003 still addresses **Application logging** in **Login functionality**. Extending that rule to an audit store needs a separate semantic decision.
3. Find unanswered questions about events, permissible data, database selection, durability, unavailable storage, controlled adoption and additional verification. A rationale or acceptance criterion cannot remove these blockers. Confirm that authorization and its export are unavailable. Read the prior correction assessments for TEST-005 and TEST-006 as historical context.
4. Choose **Export draft JSON**. Check the draft notice, outstanding findings and null authorization. Save Project to a separate file. Open it in a new browser profile. Confirm R4, four revisions, the planning request, design review, application logging boundary and original execution statuses.
5. On a disposable copy, edit an originating question or dependency in Business Requests. Reopen the recorded version and confirm the outdated label. Inspect its historical evidence, then regenerate. Review remains specific to each version.

### Separate positive exercise

1. Open [the synthetic project](MVP/20/positive.jframework-project.json) in a separate session. Its single rule declares “Disable Previous on page one. Enable Previous on any later page. Do not fetch any data when Previous is disabled.” Use Projects → Implementation Specification. Set **Origin** to selected declarations only, expand **Model boundary** and select **RULE-020**. No real project data is required.
2. Prepare a draft with exclusions and assessment empty. Inspect the blocking boundary check. Enter a fixture reviewer name and a rationale, return the version for clarification, then export a draft. [Representative draft from this exercise](MVP/20/example.draft.json).
3. Exclude all other controls, networking, data access and infrastructure. Assess the control as local to the declared boundary, with no external service. Regenerate. Check the approved decision and both CASE-020 and CASE-021 scenarios, including preconditions, expectations, evidence and original proposed execution status.
4. Enter a developer name and a reason covering both cases. Record review. Provide a separate authorization rationale and explicitly authorize implementation. Export authorized JSON twice and compare bytes. Edit the notes and check the download lock. Regenerate, confirm the prior version is historical and repeat review for any new authorization.
5. Save and reopen the project. Check the history, actor, reasons and file hashes. Concrete acceptance decisions in this exercise belong solely to the fixture. The review concerns structural completeness. No scenario has run.

## JSON contract

The provider-independent local contract uses type `jframework.implementation-specification` and `formatVersion` **0.1**. The contract treats all supplied text as data. The workspace renders the recorded specification directly. A consumer should fail closed on unknown versions or purposes.

| Field group | Interpretation |
| --- | --- |
| `purpose`, `notice`, `status`, `outstanding` | A draft is exclusively for clarification or research. A draft can carry historical review, always with null authorization. Outdated drafts retain their original scope. Only an authorized file containing an explicit matching authorization is actionable within the recorded scope. |
| `specificationId`, `version`, `specificationSha256`, `scopeSha256` | Stable UUID-based identity and increasing version. The content digest covers the UTF-8 bytes of the object containing id, version and content, in that order, serialized with two-space JSON indentation and one final LF. Content equals the specification field. Scope uses compact JSON serialization in recorded field order. |
| `specification` | Project, feature, active revision and timestamp, SHA-256 of exact model text and planning snapshot, decision and correction bindings, objective, technologies, selected identifiers, exclusions, assessment, notes and unexecuted proposed criteria. Declared limits, original constraint targets and semantic relationships remain traceable. |
| `proposals`, `designs`, `planningLinks` inside the specification | Request and plan excerpts, selected items and recursive prerequisites, request and response fingerprints, reviewed alternatives, incorporated review IDs, provenance, assumptions, dependencies and unverified findings. Research claims remain advisory. |
| `declarations`, `requirements`, `relationships` | Revision-relative IDs, source categories, JSON paths and offsets, classification, source language, declared dependencies, governing decisions, review status and verification links. Scoped declarations are export projections, never a new editable model. |
| `verification`, `corrections`, `acceptanceCriteria` | Original scenario IDs, requirement links, basis, scenario, declared conditions, polarity, expectations, requested evidence and execution status. Missing values stay missing. Criteria are proposed. Historical corrections carry revision and applicability. |
| `findings`, `ready`, `reviewState`, `review`, `authorization` | Scoped checks and source references, structural outcome and local developer actions with identity, UTC time, rationale and exact edition digest. Export provenance records purpose, timestamp and digest of the downloaded bytes in the project. |

Use the exact original serialization for digest checks. Re-encoding, changing property order or line endings can change the digest. For the supplied synthetic example the expected scope digest is `d73d609750628682391ac193786b54658fa6a37df07205f97bb2f64e41c6b0ec`. The example specification digest is `3b4abf80a289203cd808cc1a64ad3c780d2ab22cbd6e9056739df5604e81de81`. The digest of a download is separate from the specification digest. For a live implementation handoff, recheck the project, feature, active revision, scope and planning binding in Studio at use time. Standalone files cannot detect subsequent edits to the project.

## Independent digest verification · format 0.1

The original calculation is reproducible. **Neither specification nor planning required a hash-format change.** Compact JSON of the visible specification omits its version envelope and uses different whitespace. Compact JSON of the visible proposals cannot reproduce the underlying planning projection: some planning inputs are referenced by digest or intentionally excluded from the download.

[Offline verifier](MVP/20/verify-digests.mjs) uses only Node standard libraries. It reads files locally without executing their contents or rewriting any inputs. From the repository root, use Node 24:

~~~powershell
node MVP/20/verify-digests.mjs MVP/20/example.draft.json

# Substitute your own downloaded file and its original saved workspace.
node MVP/20/verify-digests.mjs "D:\Acceptance\request.v1.draft.json" "D:\Acceptance\matching-project.json"

# Calculate the exact download hash independently.
(Get-FileHash -LiteralPath 'D:\Acceptance\request.v1.draft.json' -Algorithm SHA256).Hash.ToLowerInvariant()
~~~

The example draft uses the isolated model boundary. The first command compares the three content and context digests, then prints the file hash without claiming a project receipt. The second command validates the project artifacts, reconstructs the planning projection and checks the corresponding saved export receipt when available. Choose a snapshot saved **after** the export and **before** changes to its planning context. A current package can contain an old edition whose original planning snapshot is no longer available. A planning mismatch in that case means the supplied planning context differs. Keep the original planning snapshot for independent reconstruction.

### Byte rules

All digests use SHA-256, expressed as 64 lowercase hexadecimal characters. Hash the specified UTF-8 bytes. The two JSON encodings preserve ECMAScript property enumeration order, exact string values and array order. They do not sort keys. Keep the parsed object order, preserve Unicode, use standard JavaScript number and escape formatting, omit undefined object members and retain explicit null. No Unicode normalization or BOM is added. A physical CRLF, a BOM or an extra LF can change a file digest. Newlines **inside** JSON strings are escaped by JSON.stringify. A syntactically equivalent pretty printer can produce different bytes.

~~~js
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = readFileSync(process.argv[2]);
const e = JSON.parse(bytes.toString('utf8'));
const content = e.specification;
const wrapper = { id: e.specificationId, version: e.version, content };
const specificationSha256 = sha(JSON.stringify(wrapper, null, 2) + '\n');
const scopeSha256 = sha(JSON.stringify(content.scope));
const exportSha256 = sha(bytes);
~~~

- **specificationSha256** binds the exact persisted, filtered edition. Reconstruct the wrapper with property order `id`, `version`, `content`. Serialize with two spaces, LF line separators and exactly one trailing LF. Review, authorization, file receipts and outer notices are separate. The editor, command validation, package restore and download all use the same calculation. Compare this value to the root specification digest, the record digest and the content references on review and authorization. A new edition can have different bytes even with the same model.
- **scopeSha256** is SHA-256 of compact `JSON.stringify(content.scope)`, without a trailing newline. It binds the request ID, direct selections in recorded order, explicit exclusions, applicability assessment, criteria and notes. Do not insert transitive dependencies into the direct selection. Compare to both the root digest and `content.binding.scopeSha256`.
- **planningSha256** is SHA-256 of compact `JSON.stringify(projection)`, without a trailing newline. The input is the originating *unfiltered* planning snapshot as held by Studio. It includes property omissions and solution binding details absent from the draft. The planning-only digest in the solution request has a different input. See the exact algorithm below.
- **Export artifact SHA-256** covers the entire original download byte stream, including its purpose, notice, status, outstanding findings, review, authorization and final LF. Read the file in binary mode. Match its digest against an edition export receipt, the manifest's files list and the artifact identity. Decode the matching Base64 payload, compare the exact bytes with the download and verify byteSize. Save time is receipt metadata. The separate record digest hashes the serialized edition record, including receipts. Repeated downloads can have the same artifact digest and distinct receipts.

### Reconstruct the planning projection

The [verifier's planningFor function](MVP/20/verify-digests.mjs) provides the complete executable example. Start with the workspace manifest, scope and original request artifacts. Preserve object and array order throughout.

1. Locate the business request by scope.requestId. Filter its plan items in saved plan order using the explicitly checked IDs. Follow dependencies depth first in each item's stored order. Keep the first occurrence of each ID and remove direct selections from this prerequisite list. Combine selections then prerequisites as the included group.
2. Keep the remaining items in plan order if they depend on any included item, share a typed target with a selected plan reference, or review a verification scenario.
3. In project record order, keep designs whose originating request names this plan and an included item. Read the origin object from the original request artifact, using exact stored SHA-256 references. Map these records to origin, request digest, ordered response digests, manual alternatives, developer reviews and incorporated decisions. Never substitute displayed option text.
4. Serialize this exact object literal. Spread preserves existing field positions. Replacing the existing items property retains its position. Setting the nested plan to undefined omits the property during serialization. A model-only scope has null business and plan, with empty lists elsewhere.

~~~js
const projection = {
  neighbouring,
  business: business ? { ...business, plan: undefined } : null,
  plan: plan ? { ...plan, items } : null,
  dependencies,
  solutions: solutions.map(d => ({
    origin: d.origin,
    request: d.request,
    responses: d.responses,
    manual: d.manual,
    reviews: d.reviews,
    incorporated: d.incorporated
  }))
};
const planningSha256 = sha(JSON.stringify(projection));
~~~

A standalone planning export cannot independently establish the hidden original context, receipt provenance or current eligibility. A matching digest verifies integrity against its reference. It does not authenticate a signer. Studio retains the original records and download bytes when reopening older snapshots. Regenerate to apply updated filtering or reconcile a changed context. The newly prepared edition requires its own review.

### Stabilized readiness and filtering

The counter counts **explicitly selected** items. Select all follows plan order. Deselect all clears that direct list. A prerequisite remains included by the existing dependency closure if another selected item needs it. Model declarations and supplementary fields are independent of these two buttons.

Readiness groups use severity and area. Expand a group to inspect the individual source links and original messages. A satisfied check for one source does not cancel a blocker for another. Remaining workflow and scenario-basis blockers distinguish an observed sequence from approved target behaviour. Declared requirements still need functional coverage and evidence. An assessment can explain the applicability of adjacent concerns. It cannot resolve an outstanding prerequisite, scoped verification extension, decision, evidence gap or adoption. The original boundary of **BR-003** remains **Application logging** within **Login functionality**. An advisory readiness entry for this binding describes the absence of an additional decision at that boundary. The adopted restriction still applies.

The 0.1 implementation export filter allows only standalone evidence references to the approved PostgreSQL commit documentation, AWS transactional outbox guidance and OWASP logging cheat sheet. It rejects modified hosts, credentials, query strings, fragments and runtime addresses. Negative password and token retention assertions are checked as policy text and the rest of each line still undergoes screening. Runtime data and secret assignments stay filtered. Historical exports retain any prior redactions. The correction text is recovered from the original, integrity-checked review artifacts only during fresh preparation. Filtering cannot verify a publication's factual accuracy.

## Authority and structural readiness

| Source | Treatment |
| --- | --- |
| Observations, descriptive workflows, source findings and historic evidence | Context only. Studio does not promote an observed implementation to a target rule. |
| Explicit normative declarations | Existing requirements need an explicit authoritative classification and statement. Developer intent in a target rule or workflow requires the exact approved governing decision revision. The original boundary applies. |
| Plan changes | Proposed implementation or unresolved requirements. Prerequisites stay visible. Known solution, preference and incorporation leave semantic adoption pending until the existing controlled process records the matching result. |
| Reviewed design alternative | Technical recommendation. AI observations and research remain unverified. A planning preference cannot approve a business or technical decision. |
| Developer additions | Scope assessment, exclusions, notes and proposed criteria. They neither amend existing statements nor replace missing evidence. |

The semantic index identifies selected current declarations and plan links, related semantic references, children, decisions and relevant verification scenarios. The planning service resolves transitive prerequisites. The working revision supplies implementation context. Studio blocks ambiguous or missing references, stale plans, unsupported changes, unresolved decisions, missing authority, explicitly scoped unknowns, absent evidence and applicable correction requests. A pending question tied to an in-scope ID blocks authorization. Other uncertainties require a recorded applicability assessment, and remain visible as advisories. Acknowledgements cannot convert a blocking condition to satisfied.

A bounded ready case needs normative requirements, declared technology and scope, an applicability assessment, exclusions, current references and complete functional coverage. The conservative coverage rule checks explicit positive and negative scenarios per authoritative requirement with preconditions, expectations and evidence. Scenario execution remains independent. Missing structured information requires work in the source workspace. An unsupported change stays pending. Structural completeness is a review gate, never a correctness judgment.

## Review, changes and portability

Preparation freezes a version. Review and authorization are distinct commands, each with a nonempty actor and rationale. Returning an edition for clarification preserves the review and requires a new version. Regeneration keeps the ID, advances the version and starts a fresh review. Signoffs identify a local actor by declaration. They provide no authenticated identity or cryptographic signature.

The model digest covers the active model. The planning digest covers the originating business request, plan context, selected items, prerequisites, adjacent assessment context and relevant design identities, artifact hashes, alternatives and decisions. The edition digest also binds the scope, findings and verification. Both UI and command handlers check currency. Staleness, edited boundaries, superseded versions and missing approvals preclude a current authorized download. Save Project explicitly to retain new work. History travels with the portable project using the existing artifact table. Old records remain inspectable after regeneration.

**Limits.** Text matching and the existing index determine relevance. Human review must confirm applicability, evidence quality and undeclared dependencies. Narrower scenarios may still require additional structured modelling before Studio recognizes coverage. Common credential fields, runtime addresses and sensitive lines are filtered. A filtered source can block readiness. Inspect developer text and exported files before sharing. Byte integrity cannot establish trust in a project supplied by another party. This workspace has no provider connection, code generation, execution, deployment or new adoption path.

