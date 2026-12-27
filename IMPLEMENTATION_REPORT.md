# JFramework Studio implementation report

## MVP 25 · Implementation Feedback & Controlled Model Evolution

Studio v0.25.0 on 25-Implementation-Feedback-and-Controlled-Model-Evolution. Developer acceptance passed. IMP-002 closed. The released v0.24.0 baseline matched origin/main and clean local main. The accepted feature commit was an ancestor with an identical tree. IMP-001 was closed. Baseline checks passed with 399 tests, a production build and 12 protected artifacts.

Implementation Review links to the bound result or a read-only eligibility explanation. Feedback rechecks the original authorization and developer acceptance, exports a scoped read-only comparison request and imports a separate local analysis. Studio reuses evidence locators, semantic inspection, protected context comparison, revision guards and portable artifact storage. A separate review and explicit replacement are required. The candidate can change only feedback-owned technical observations. Ineligible attempts and previous records remain inspectable. See [contract and limitations](IMPLEMENTATION_FEEDBACK.md) and [manual scenarios](MVP_25_MANUAL_ACCEPTANCE.md).

### IMP-002 · Developer Review Outcome Mismatch · closed after developer regression

Both component initialization and record selection initialized the second outcome, Request changes. The select received its value before Angular created the repeated options. The browser displayed the first option, Accept observation, without firing change. The untouched form therefore passed the second outcome to the workspace. The workspace cloned the vote, the domain validated it and the package preserved it faithfully.

Options now select their initial value when rendered. Eligible candidates start at Accept observation and blocked candidates at Request changes with acceptance disabled. Selecting a record clears the previous choice. The button guards and submission read the displayed select value. Unknown values stop submission. The original domain checks, review digests, persistence and history remain intact. Historical Request changes records cannot reveal the developer’s intended choice and retain their original meaning.

A rendered regression failed before the fix because the untouched form allowed submission before acknowledgement. Four new rendered cases cover the untouched default and each explicit outcome, exact decision round trips, acknowledgement gating and preservation of R1. Existing negative cases reject blocked evidence and missing checks. Final verification passed 411/411 tests across 26 files, production build, Git whitespace checks and all 12 protected byte-count and SHA-256 checks.

Chrome opened the local test B imp001-saved.json, generated a fresh synthetic request and imported matching simulated OBS-020 evidence. The browser read the default selection without changing or focusing it, completed both acknowledgements and recorded Accept observation. Controlled adoption became available. Saving and reopening preserved the decision and the single R1 revision. Chrome also reopened the prior Request changes project with its recorded outcome intact. See [focused developer steps](MVP_25_MANUAL_ACCEPTANCE.md#imp-002).

### Final acceptance and verification sources

**Developer observations** · All four main scenarios passed.

- A passed on the real WpfAlbasBook R4 clarification-only handoff. Feedback authority was unavailable.
- B passed. Failed results remained ineligible and historical or superseded submissions had no current authority.
- C passed. The developer selected the accepted current result, exported a synthetic request and verified its exact binding and SHA-256.
- D passed. Local TXT and bound JSON produced OBS-020 as a confirmed addition with one structural difference. R1 stayed active. An additional response bound to another request was rejected.
- IMP-002 passed after two reproductions of the original defect. Leaving Outcome untouched recorded Accept observation in the decision and history. Studio showed Ready for controlled adoption at R1.
- Explicit authorization created R2 with parent R1 and activated R2. History showed Adopted R2, retained the review and adoption authorization and marked R1 authority historical. Functional execution and deployment remained unauthorized.

**Agent checks** · Chrome reopened the prior Request changes record unchanged. The developer could not independently repeat this historical check because the original fixture was unavailable. Chrome also exercised an untouched Outcome, contradictory evidence and synthetic adoption. Independent package comparisons verified the single R1 → R2 child, identical R1, all original artifacts and identical model content outside technical findings, including rules, developer decisions and scenario statuses. The request, source and response hashes linked through review to the adopted candidate. Reopening reconstructed the reconciliation. All 11 synthetic and 19 real artifact payloads passed Base64, size and digest checks. The real project retained its four revisions and seven original verification statuses.

The automated suite rejected repeated adoption, failed and superseded attempts, stale specifications and reviews, contradictions, unsupported findings, incorrect request hashes, missing evidence and altered review provenance. All 411 tests passed in 26 files. The production build, whitespace check and 12 protected artifact byte counts and SHA-256 digests passed. No mandatory check remains open.

MVP 25 completes the first development stage of JFramework Studio. The controlled development lifecycle connects Source Analysis → Semantic Model → Visual System Explorer → Visual Component Designer → Implementation Specification → Design Handoff → Implementation Review → Implementation Feedback → Controlled Model Evolution.

Studio keeps agent-reported evidence separate from independently verified evidence. It does not execute target application tests. Adoption covers only explicitly authorized, evidence-bound technical findings supported by the current contract. Full automatic source-model synchronization remains unavailable. Roslyn integration and real-world development validation belong to the next stage.

### Initial engineering verification

- 407/407 automated tests in 26 files, including eight new cases. Production build and Git whitespace checks passed. All 12 protected files matched trusted byte counts and SHA-256 in the working tree, index, release and origin/main.
- Chrome opened the real R4 clarification handoff without feedback authority. The saved copy reopened at R4 with all four revisions, all 19 original artifacts and the separate audit request preserved. Seven scenarios retained proposedNotExecuted status.
- Chrome blocked failed and superseded attempts. The eligible synthetic pagination case exported the inspected request, imported simulated member evidence and exposed a contradiction on a separate run. Explicit review followed by adoption produced R2. The saved copy retained R1 and all seven previous artifacts. All 11 payloads passed byte count, Base64 and SHA-256 checks. Reopening showed the adopted revision and decision.
- These checks exercise Studio with local data. No target application was modified or functionally tested. The developer must evaluate the meaning of source observations and the reliability of the external analysis. Advanced source parsing and execution remain outside this workflow.

## MVP 24 · Implementation Review

### Final developer acceptance · v0.24.0

The developer accepted MVP 24 and closed IMP-001 after all three stabilization scenarios passed.

| Scenario | Developer result |
|---|---|
| S1 · Failed result | Passed. Missing mandatory coverage and evidence blocked acceptance. |
| S2 · Successful result | Passed. The developer accepted the complete submission and successfully recorded the decision. |
| S3 · Historical compatibility | Passed. Original decisions remained available as history without granting current acceptance. |

### IMP-001 · Acceptance guard · closed

Developer testing passed the other MVP 24 capabilities and reproduced the failed-report acceptance defect. The original form checked currency and the overall sign-off checked unanimous item choices, supersession and authorization. The comparison gaps never participated in the decision. A developer could select every approval on the failed report despite the 11 visible gaps.

The requirement comparison now distinguishes mandatory blockers from advisories. The same eligibility function drives the item and overall choices, submission lock, recorded acceptance label and domain check. Before writing any acceptance, including an accepted item under another outcome, the service validates the exact submission, current attempt and live handoff, then evaluates the draft. Failure leaves the existing immutable history and project state untouched. Non-acceptance decisions stay available. The [focused checks](MVP_24_MANUAL_ACCEPTANCE.md) describe the policy. Approval is limited to the reported submission. Evidence references remain unverified.

- Chrome · Original current authorized v1 synthetic pagination project. Failed result IR-cc47c931-8812-4995-8ad4-a3f79cf6b1e0 showed 11 comparison gaps. Both item acceptances and the overall acceptance were disabled. Forced selections could not record acceptance. Changes requested was recorded. Successful IR-0eba4dfa-170b-467b-8a2c-b22034647506 unlocked overall acceptance only after both items were accepted. An open finding blocked recording. Clearing it restored eligibility. Saving a separate copy and reopening restored the two distinct reviews.
- Compatibility · Chrome opened the developer's two-attempt MVP24 snapshot on unsigned specification v2. Both historical approvals were inspectable with current acceptance locked. The untouched original history, result bytes, specifications, approvals and handoff artifacts matched the saved copy. Restore validates historical records under their existing structural contract. The new eligibility policy applies to live decisions and current labels. No format, digest, semantic revision or scenario execution changes.
- Verification · 399/399 tests across 26 files, including all 394 prior cases and five new focused regressions. Production build, whitespace and all 12 protected artifact checks passed. The old assertion accepting unsupported implementation claims now expects rejection. Other approval-dependent fixtures use complete synthetic reports with resolved findings so stale inputs, duplicate attempts, history integrity, CRLF bytes and identity checks continue testing their original paths. The original rendered test now exercises the disabled options and direct recording guard as well. No test was removed or skipped.


Studio **v0.24.0** · `24-Implementation-Review`. The clean local main and origin/main matched at merge e9714c456130a145947bb76545894812c490fc9e. The v0.23.0 release commit was an ancestor with the same tree. All 378 baseline tests and 12 protected artifact checks passed before branch creation. The [acceptance guide](MVP_24_MANUAL_ACCEPTANCE.md) records the final developer results.

### Result and review boundaries

Implementation Review opens from Design Handoff or an individual stored request. Its [provider-independent contract](IMPLEMENTATION_RESULT_FORMAT.md) includes a bound download template, agent instructions and a [fictional example](implementation-result.example.json). Import verifies the stored request, specification signoffs, exact identities, revision, version and digests before replacing workspace state. Record ordering preserves independent attempts. Approval checks the active authorization again at the moment of recording. No new authorization mechanism was introduced.

Comparison reuses the saved declaration, authorized requirements, scenarios and visual context. It highlights missing coverage and evidence, unmapped files, unknown components, open decisions and explicit deviations. Every reported scenario is shown alongside the original expectation and execution state. An accepted review is limited to the exact report digest and recorded boundaries. No new model, execution event, generated source, deployment grant or provider integration is produced. Review history is local, with byte preservation and atomic [project validation](PROJECT_PACKAGE_FORMAT.md).

### Verification before IMP-001 stabilization

- 394/394 automated tests passed in 26 files. The 16 new tests include rendered upload and review, clarification rejection, all binding fields, coverage gaps, sensitive text, exact byte restoration, historical authority, 0.1 compatibility, stale inputs, duplicate attempts, version-specific decisions and atomic rejection. Production build and Git whitespace checks passed. All twelve protected artifacts matched their trusted lengths and SHA-256 values in the working tree, index, release and origin/main.
- Real R4 · Chrome opened the developer's v23 project and followed the external logging proposal to its clarification-only handoff. Import was disabled and no acceptance control was present. A separate save preserved the 19 original artifacts, four revisions, the planning request for the dedicated audit database and the clarification review. No implementation submission was added to this project.
- Synthetic pagination · An isolated copy of the approved design was used to generate a separate specification with its own local fixture review, explicit authorization and authorized request. Chrome downloaded a bound template. Incorrect hashes and sensitive content were rejected. A synthetic complete submission was explicitly reviewed. Partial, scope-deviation, subsequent and failed cases were exercised. An independent profile restored the four saved attempts. Earlier acceptance stayed on the first attempt, which was historical. Both scenario execution statuses remained proposedNotExecuted.
- Historical project · The supplied final pagination project retained v1 review and authorization and unsigned v2. A mismatched report failed. A report bound to its own original v1 request restored as historical with current acceptance disabled. Existing editions, authority and handoff bytes matched on reopen.
- Independent package checks compared every existing artifact and every non-snapshot project section against the inputs. The current fixture grew from 4 to 8 artifacts and the historical fixture from 6 to 7, solely from imported report bytes. Original file bytes, byte counts, canonical Base64, SHA-256, ordered review history and event references were checked separately. Browser downloads and developer exports remain local and untracked.

### Limits

Reported file and test mappings are declarations. Static mapping gaps cannot establish actual source compliance or authenticate the reporter. Evidence references remain inert. The sensitive-text policy rejects recognized patterns and requires prior manual sanitization. Review identity is developer-entered and hashes detect inconsistency without establishing authorship. Functional execution and assessment of deployed behaviour are outside this review.

## MVP 23 · Design-to-Implementation Handoff

Studio v0.23.0 on `23-Design-to-Implementation-Handoff` started at clean v0.22.0 (c658d1288ef5e3b0a78112afb280ca02f6471e8e), matching origin/main. All 360 baseline tests passed. All [five original groups](MVP_23_MANUAL_ACCEPTANCE.md) passed developer verification. Independent inspection confirmed package integrity, exact requests, version-bound authorization and stale implementation export protection. Both IMP-001 checks passed final developer acceptance. The independent R4 comparison verified the semantic context of all 12 observed declarations in format 0.2. The developer confirmed the same context in the live Original declarations and evidence rows.

### IMP-001 · Semantic context stabilization

The original shared allowlist missed description and workflow-specific properties. The panel and both handoff purposes now use the same scoped 0.2 projection. It uses existing declaration categories and the workflow diagram projection to separate list order, exception handling and explicit transitions. The original 0.1 projection still validates historical requests and the signed specification input. Original stored bytes, authorization digests and export events are retained. The field filter marks withheld text and blocks an incomplete implementation handoff. Free text still needs human inspection.

Chrome opened the developer's R4 MVP23 export, generated a new clarification and compared the finding and ten descriptions with the bound model. WF-001 preserves STEP-001 through STEP-009 in order and STEP-010 separately as exception handling. All 12 observed declarations now have context. The TF-003 persistence and transmission uncertainty remains explicit. The new JSON matched the preview. Its SHA-256 was `9f04f3f1867cdb079a2e9c102801760da9facba366a13b551b6a954b17156eb4`.

The saved copy retained R4, four revisions, all 19 original artifacts byte for byte including the request and design, original review and download history, all planning records and seven proposedNotExecuted scenarios. The independent database request remained separate. The clarification review stayed in force with implementation disabled, 17 impact declarations and three verification candidates. The new request was the twentieth artifact.

On the developer's final synthetic project Chrome confirmed historical implementation download was locked and clarification export succeeded. Package comparison retained approved design v1, reviewed and authorized specification v1, unsigned v2 and both previous requests and event histories. Both saved projects reopened with mixed-version history.

The expanded rows now render the scoped descriptions, declared workflow order and exception context alongside the existing inspection and evidence links. Chrome confirmed the finding, nine steps and separate exception handler against R4 without preparing a preview. This display change preserved the JSON contract and digest algorithms.

Final suite passed 378/378 across 26 files, including all 373 previous tests and five regressions for ordered observations, declared topology, sensitive text, mixed history and expanded declaration rows. Git diff whitespace checks passed. Production build passed. All twelve protected artifacts matched trusted byte counts and SHA-256 in the working tree, index and release baseline.

Designer now opens a saved-version projection with separate clarification and implementation previews, evidence inspection, scoped authority and portable export history. Linked and independent proposals feed the existing specification workflow. [Request and persistence contracts](DESIGN_HANDOFF.md) explain the integrity checks, filtering and historical limitations.

### Original MVP 23 automated and browser checks

- 373/373 tests across 26 files, including 13 handoff tests. Production build passed. Twelve protected files matched trusted byte sizes and SHA-256 from the v0.14.0 report in the working tree, index and v0.22.0 baseline.
- Chrome exported the real R4 clarification request and reproduced its exact bytes after fresh-profile restoration. SHA-256 `77215224a4a6289d7274b3a849e89fb91dc31d828db9395231b05914ab57b490`. Two references, 17 impact declarations, 16 declared relationships, zero computed neighbours, three questions, two verification gaps and three candidate scenarios. The independent v1 proposal remained returned for clarification. Existing logging constraints grant no external integration authority. Planning remained unchanged.
- Independent package comparison confirmed all four original revisions, all 18 original Base64 artifacts and their sizes and hashes, the original design reviews, solution and specification records. The additional artifact is the clarification request. All seven verification scenarios retained their original unexecuted status.
- In an isolated synthetic pagination project Chrome created and approved a local Previous availability proposal, generated a specification, recorded review and explicitly authorized that edition. The implementation JSON matched on fresh-profile export (SHA-256 `c0d9d66a28b611fcf2638ec7a6253850064ae54298eae41125f2b6225475a887`). Regeneration preserved the original preview and blocked both reuse and download. These are local workflow checks. No implementation or functional execution is asserted.

Developer files and generated requests remain local. No release operations performed.

## MVP 22 · Visual Component Designer

Studio v0.22.0 started on `22-Visual-Component-Designer` from the clean release tag `v0.21.0` at `7c7c9db081956f90b1d8878ddb420d49d6b8ee78`. HEAD, the tag and version files agreed before work began. All twelve protected repository artifacts passed at baseline. MVP 22 received final developer acceptance. All five original manual acceptance groups and both stabilization scenarios (S1 and S2) passed.

### Delivery and authority

The read-only Visual System Explorer now offers **Design Mode** for a project with an identified feature. Existing navigation, lenses, search, inspection and camera state stay in the Explorer. A separate bounded comparison uses the common renderer with dashed proposals, explicit FROM and TO markers and undirected associations. Structured endpoint choices and canvas picks use current, unique declaration identities. The developer can create multiple designs, edit proposed components and typed relationships, confirm removal of linked proposals, inspect existing authority and compare current and proposed views.

The project owns versioned proposal data. Declared references, bounded computed neighbours, business rules, developer decisions, scenario candidates and missing coverage are shown separately in Impact. Draft validation distinguishes structural errors, questions, constraints, cycles and verification gaps. Review records developer, rationale, time, base and exact content binding. An edit starts a fresh draft on save and retains the historical decision. Approval is design-only. There is no automatic adoption, functional test execution, implementation authorization, source generation, external API operation or agent integration.

### Final developer acceptance · 5/5 original groups passed

The developer confirmed Explorer navigation and the transition to Design Mode, creation of the proposed LogToExternalApi component, attachment of BR-003 and an undirected integration association with WF-001, the change preview and impact review, and persistence across browser profiles. The developer reviewed v1 and chose **Return for clarification**. The restored R4 version is **Clarification needed**. This acceptance fixture differs from the earlier incomplete smoke-test copy described below. No new business request, adoption or implementation authority follows from this disposition.

### Final stabilization · developer accepted S1 and S2

The developer confirmed saved design discovery, improved component and relationship readability, correct connector markers and selection highlighting, and the expanded canvas presentation. Reopening the project restored the original design and review history. The developer independently reproduced the documented review digest. Acceptance covers Studio functionality. The R4 proposal remains at **Clarification needed · v1**, with implementation approval disabled.

| Finding | Implementation and independent evidence |
| --- | --- |
| IMP-001 | Explorer displays the saved portfolio count and each draft's latest objective, disposition, version and revision. It uses feature and project IDs and the working model digest to distinguish active, earlier, other and mismatched bases. This presentation leaves the semantic index and graph untouched. |
| IMP-002 | The proposal name labels the node. Long labels use width-bounded ellipsis. Stable keys remain intact in Properties and in saved content. The proposal diagram allows more space for wrapped relationship labels. Existing endpoint shapes, proposal styling and selection remain in effect. Adaptive layouts and advanced obstacle routing remain future work. |
| IMP-003 | Reconstructed the seven-field JSON array independently using .NET raw JSON tokens and UTF-8, then repeated the calculation in Node.js. The reviewed R4 version used 1,930 bytes and matched `4cf137eeab788fa3a8428ad73939485ef061c5ca624c352896f97a6f6ef8c1c0`. The R4 artifact SHA-256 was `b81e9e1f722ca9c36e9892207c8605a0239406862d0467e3ddba6d1405c70ef8`. The whole 2,681-byte portfolio hashed to `529c03696c12144a842c589777bcf908529d5ea6656a9f1c3d21e4d9bfd1e4f9`. No digest algorithm or storage change was needed. [Reproduction and field order](VISUAL_DESIGN_DRAFT_CONTRACT.md#reviewed-content-digest--imp-003) |

Chrome opened the developer's saved project with a clean profile. Explorer showed Design Mode (1), Current revision R4 and Clarification needed v1 before mode entry. Both 560 × 488 and 1372 × 689 canvas views displayed the full component name inside its node and kept both circular markers. Clicking the proposal exposed its original stable ID. Selecting the relationship highlighted its two actual endpoints. The clarification review digest remained visible and approval remained disabled. Returning to Explorer preserved the saved status. The source file was re-read and matched the original bytes.

| R4 check | Expected and observed |
| --- | --- |
| Explicit references | 2 · BR-003 and WF-001 |
| Declared structure / computed neighbourhood / potential declarations | 16 / 0 / 17 |
| Candidate verification | TEST-001, TEST-003 and TEST-007 · all proposedNotExecuted |
| Structural errors / questions / verification gaps | 0 / 3 / 2 |
| Review and implementation | v1 · Clarification needed · no authorization |

Independent comparison with the R4 MVP21 baseline confirmed four original revisions with R4 active and 17 unchanged embedded artifacts, including the original workflows, planning, solution designs, specifications and verification information. All 18 artifacts passed canonical Base64, exact length and SHA-256 checks. All seven verification scenarios retained their proposedNotExecuted status. The clarification event remains historical. The audit database request was not linked automatically. The local developer export is excluded from Git.

Final checks on v0.22.0 passed 360/360 tests in 25 files, retaining the existing 354. Six new tests cover read-only discovery, history and digest scope, canvas labels, connector styling, an independent UTF-8 test vector and the identity/version binding. The production build and Git whitespace checks passed. All twelve protected repository artifacts matched the trusted sizes and SHA-256 digests in the worktree, index and released baseline. The application version remains v0.22.0. The developer accepted the final stabilization changes.

### Initial acceptance evidence

- **Focused and regression tests.** 354/354 passed in 25 files, preserving the 329 released tests. The 25 additions cover overlay and index isolation, typed endpoints, identifiers, removal and cascades, traceability, impact, planning ties, unresolved data, cycles, detector limits, review order, version invalidation, stale base binding, package history, dirty state and atomic failure. A synthetic catalog example exercised the rendered positive review, approval and subsequent edit. The synthetic review was separate from the real project.
- **Production.** Production bundle generation passed for v0.22.0. Git whitespace validation passed. All twelve protected files matched trusted exact sizes and SHA-256 digests in the working tree, index and released baseline. The trusted byte table comes from the v0.14.0 implementation report. The developer input and exports remain local, outside tracked source.
- **Chrome.** Opened the original `WpfAlbasBook.jframework-project-R4-MVP21.json` in a temporary profile. Entered Design Mode for FEAT-001 at R4, created **LogToExternalApi** with identifier CMP-LOG-OPT, checked the mode round trip and attached BR-003 and DI-002 as scoped review context. Used a canvas pick on WF-002 and selected an undirected integration association explicitly. Inspected the comparison and Impact, saved draft v1 and downloaded to a separate temporary directory. Reopened that project in a fresh profile, checked the proposal, unresolved technical decisions and disabled approval, then saved again. The representative proposal remains an independent, incomplete draft without a review event or planning link.
- **Independent comparison.** The original contained 17 artifacts and four revisions. Each design export contained all 17 unchanged records plus one portfolio artifact. Decoded byte lengths, canonical Base64 and SHA-256 matched for all 18 artifacts in both exports. The two portfolio references matched. The base matched the exact R4 model artifact. The model including revision history, WF-001 and WF-002, planning, solution designs, implementation specifications and project metadata remained unchanged. All seven verification scenarios continued to declare `proposedNotExecuted`. The open logging restriction and decision kept their original application-logging scope. The audit database request stayed separate. No endpoint, credentials, authentication, contract or delivery decisions were supplied.
- **Limits.** Per-feature projection relies on named, uniquely indexed declarations. Neighbourhoods and overlay size are bounded. Developers must confirm applicability and resolve open questions. Stage and content integrity are checked locally. Reviewer identity is locally entered. The original semantic model remains the sole source of adopted declarations. Form edits require Save draft and portable copies require Save Project.

[Designer and impact scope](VISUAL_COMPONENT_DESIGNER.md) · [Draft binding and persistence](VISUAL_DESIGN_DRAFT_CONTRACT.md) · [Manual acceptance groups](MVP_22_MANUAL_ACCEPTANCE.md)

## MVP 21 · Visual System Explorer

Studio v0.21.0 on `21-Visual-System-Explorer` started from a clean checkout matching the released v0.20.0 tag. The original 316 tests passed at baseline. The developer accepted all five manual groups and the final stabilization changes, including search focus, exact ID matching and connector markers for directed, undirected and visual grouping links. The current visual quality is accepted for MVP 21.

Project Workspace and the shared navigation open a read-only, scoped Cytoscape diagram. The semantic index, dependency traversal, workflow projection, evidence links and planning references supply the data. The canvas supports search, six perspectives, relationship and authority filters, scope history, paging, highlighting, camera controls and an expanded view. The inspector exposes original declarations, evidence, reference resolution and contextual module links.

### Developer acceptance and stabilization

The developer passed navigation, canvas interaction, perspectives and search, component and relationship inspection with parent navigation, and project persistence. The independent MVP20 to MVP21 comparison found only `snapshot.timestamp` and `snapshot.studioVersion` changed. Both exports contain 1,772,448 bytes. Substituting those two values restored byte equality. Local read-only comparison confirmed active R4, four unchanged revisions, 17 identical embedded artifacts with valid byte counts, Base64 and SHA-256, unchanged planning, designs and specifications, and seven verification scenarios still marked `proposedNotExecuted`.

- **BUG-001.** The feature boundary doubled as a selection. The resulting adjacency highlight dimmed disconnected search results. The scope stays visible while search and reset leave selection empty. Explicit selection restores highlighting.
- **IMP-001.** Directed edges use filled source squares and target triangles. Cytoscape anchors them to the two connected nodes. Stroke and markers share a colour across focus states. Selected edges emphasize both endpoint nodes. Visual grouping stays dotted and omits repeated labels until selection. Mixed dependency walks are undirected. They and dotted grouping links use small filled circles at both bound endpoints. Zoom compensation and selection colouring apply to both circles.
- **IMP-003.** Exact ID compares a complete identifier after trimming the query and folding case. Partial matching remains the default. The feature boundary stays outside the match count.
- **IMP-004.** Adaptive layouts, advanced routing and obstacle avoidance, connector distribution, large graph visualization and further visual refinements remain future work.

### Stabilization verification

- 329/329 automated tests passed in 24 files, preserving the original 323. New cases cover exact identifier filtering, search focus, saved parent state, connector endpoints and undirected links. Chrome confirmed matching circular markers on dotted group links at three zoom levels. Moving a third display node across the link left only the two bound nodes highlighted.
- Chrome reproduced 13 dimmed results and 30 dimmed links before the fix. With the fix, partial WF-002 returned 13 matches in full contrast and exact mode returned one. Parent restored the query, disabled incoming filter, selected workflow, zoom and pan. Checked endpoint colours and shapes at three zoom settings, selected endpoints and reset. The original developer packages remained local.
- Production build and Git whitespace checks passed. All twelve protected files matched trusted lengths and SHA-256 in the working tree, index and released baseline. No release actions were taken.

### Initial verification

- 323/323 tests passed in 23 files. The original shell test covers the new fourteenth navigation link. Seven synthetic tests cover 95 declarations in one category, pagination, search, empty filters, cyclic traversal, direction, unresolved references, containment, revision-sensitive approval, perspectives and source preservation.
- Production build and Git whitespace checks passed. All 12 protected artifacts matched the trusted release integrity table by SHA-256 and exact length in the working tree, index and released baseline. Developer packages and temporary downloads remain local.
- Automated Chrome checks opened the original R4 MVP20 project from Project Workspace. The Explorer showed FEAT-001, 55 indexed declarations and 14 display groups. Checks exercised scope navigation, canvas controls, filters, search, inspector selection and containment endpoints.
- Inspected WF-001, STEP-008, BR-003, DI-002, WF-002, EXT-001 and TEST-007. The observed workflow lists ten activities with zero explicit transitions. The target declares six nodes and six transitions. Inspection exposed a decision lookup using the parent field. The corrected lookup uses the indexed decision ID and exact revision. Chrome confirmed the approved target classification of BR-003, DI-002 and WF-002. Execution remains independent of declared verification.
- Chrome saved a temporary package and reopened it in a fresh profile. Both exports retained active R4, four identical model revisions including verification states, unchanged planning, designs, review and specifications, and 17 identical artifact records. Independent decoding confirmed canonical Base64, lengths and SHA-256. The original file remained byte-identical.

Coverage is limited to the loaded feature and available indexed structure. Grouping and calculated paths cannot establish architectural or runtime behaviour. The [design](VISUAL_SYSTEM_EXPLORER_DESIGN.md) describes traversal limits. The [manual guide](MVP_21_MANUAL_ACCEPTANCE.md) covers the five developer acceptance groups.

## MVP 20 · Implementation Specification

Studio v0.20.0 starts at the released v0.19.0 tag on `20-Implementation-Specification`. Developer acceptance passed all five functional groups. Stabilization remains uncommitted for developer confirmation.

### Developer acceptance · 5/5 groups passed

The developer completed all five functional acceptance groups before stabilization. In the actual R4 project the four-item scope produced six requirements and 17 declarations. The unresolved audit request remained draft-only. In the separate DEMO-020 fixture the developer completed review, explicitly authorized implementation, regenerated, confirmed that the new edition inherited no authorization, and confirmed that the earlier authorization remained historical with authorized export blocked.

**Distinct stale-context evidence.** The original automated Chrome exercise below changed a scope note and checked the download lock before regeneration. Developer acceptance separately exercised regeneration, edition history and the historical command lock. The developer reopened the MVP 20 snapshot in a second browser.

Developer JSON verification found all four original revisions, the initial 15 embedded artifacts, planning and solution-design data unchanged. The saved project retained active R4. All 17 artifacts passed byte-count, Base64 and SHA-256 inspection. The recorded draft bytes matched the developer's separately downloaded JSON. This pass independently repeated the artifact and receipt checks locally.

### Focused stabilization · v0.20.0

| Area | Verification and outcome |
| --- | --- |
| IMP-001 | In an isolated Chrome session the item link opened with one directly selected item. All four checkboxes measured 20 × 20 CSS pixels. Clicking the proposal label changed selection. Deselect all and Select all produced 0 of 4 and 4 of 4. Prerequisites remained separate from direct selections. |
| IMP-002 | Findings are grouped by severity and area, with original messages and source links. In the four-item R4 draft the browser matched all 56 grouped rows to the JSON. Independent comparison reproduced all 56 previous findings in order and at their original severity, excluding only the false redaction warning. 36 blockers remained. Approval stayed disabled. |
| Scope review | The current workflow lacks target transitions. Its observed scenarios have no approved target requirement in this scope. The adopted logging rule needs coverage, and the proposed verification extension needs evidence. Those conditions still block. Corrective reviews outside this boundary stay visible as history. Only unresolved verification work on selected items or their prerequisites triggers the direct extension gate. Adjacent work requires applicability assessment. BR-003 applies to Application logging in Login functionality. Advisory describes readiness impact. The adopted restriction is mandatory. Audit storage restrictions remain a separate unresolved decision. |
| IMP-003 | Rebuilt a local four-item draft from the read-only input. All three evidence URLs matched the AI response exactly. Compared both correction entries for TEST-005 and TEST-006 at R3 and R4 against their embedded review artifacts. All four complete records matched, including multiline descriptions and notes. No redaction markers remained in the new R4 specification. Credential-bearing URL variants, private addresses and sensitive assignments remained filtered in regression cases. |
| IMP-004 | An independent Node verifier reproduced the original developer draft's four digests and checked the original export against the recorded bytes. It also reproduced both content digests and the scope digest for the standalone synthetic authorization. The retained planning context is necessary for request-bound planning verification. The difference from hashing compact JSON was expected. Format 0.1 and the existing SHA-256 inputs were retained. No rehashing of historical snapshots was required. |
| Compatibility | Chrome opened the developer's pre-stabilization project, recovered its blocked history and reloaded a freshly saved R4 project. The new project retained identical model, planning and solution sections and the first 15 original payloads. The synthetic review flow remained independently eligible for authorization and recovery. |
| Final checks | **316/316 tests across 22 files** passed, preserving all 309 existing tests. The production build passed. The working tree, index and released baseline matched the 12 trusted size and digest anchors. Git whitespace validation passed. |

[Integrity algorithms and portable command-line verification](IMPLEMENTATION_SPECIFICATION.md#independent-digest-verification--format-01) · [Offline verifier](MVP/20/verify-digests.mjs)

### Earlier implementation evidence · before stabilization

### Implementation

Projects, Business Requests, the saved plan and individual items link to the Implementation Specification workspace. The designer uses the working semantic index and revision history, the existing planning closure, recorded adoption links, incorporated preferences and verification reviews. A record holds explicit scope, requirement references, authority, declared relationships, scoped readiness and proposed acceptance criteria. No semantic change or verification execution is performed.

Each immutable version has a content hash and separate review and authorization records. Regeneration supersedes prior authority while preserving the previous record and readiness findings. The direct application commands rebuild the bound declaration and planning context before acting. A stale record can be inspected and exported only as a historical draft. The optional project section and existing content-addressed storage retain review records and exact export bytes. Acceptance signoffs are local attestations. Actor identity is self-reported.

### Automated and browser verification

| Check | Result |
| --- | --- |
| Automated | **309/309** passed across 21 files. All 285 baseline tests and 24 MVP 20 tests passed. The focused set exercises bounded declarations, prerequisite closure, group selection, authority, scoped questions, verification gaps, stale direct commands, review history, deterministic downloads, artifact tampering, privacy, project restoration and the rendered export guard. |
| Production | `npm run build` completed at 0.20.0. |
| Protected files | All **12/12** repository fixtures matched trusted byte sizes and SHA-256 digests in the working tree, index and released v0.19.0 blobs. The reference table comes from the v0.14.0 release audit. Text conversion was disabled for all 12 paths. |
| Chrome · FEAT-001 | Opened the original MVP 19 project, followed **Resolve technical decision** from **Dedicated Login Audit Database**, verified the selected item, then selected all four plan items. The draft retained ALT-001, its incorporated review, the stated database preference and the pending technical conditions. The authorized command was disabled. The downloaded draft reported readiness false and authorization null. |
| Working scope | BR-003 retains **Application logging** within **Login functionality**. Its original restriction is visible in the declaration. Applying restrictions to independent audit storage still requires a separate decision. Event coverage, permitted fields, technology approval, failure handling, adoption, prerequisite evidence and verification extensions remain open. |
| Verification | TEST-001, TEST-003, TEST-007 retained their original proposed, unexecuted states. The correction entries for TEST-005 and TEST-006 in the R3 and R4 review history remain visible outside the selected verification set. No test correction was closed. |
| Package audit | The input remained byte-identical with SHA-256 `1e2001ef42dfe5f997cbb1b7499950e77a636ff8d71dd3b9e69163c950a6ab9e`. Independent binary and JSON comparison confirmed active R4, R1–R4 unchanged, unchanged project identity, full planning and design sections, and identical first 15 artifact records. All **17/17** records including the new specification and draft matched their canonical Base64, byte sizes and hashes. The original AI exchange is intact. |
| Separate controlled fixture | A synthetic navigation control initially lacked scope inputs. Chrome recorded a clarification request, exported a restricted v1 draft and regenerated v2 using explicit exclusions and an assessment. A synthetic reviewer traced both boundary cases and authorized only this separate rule. The authorized download bound the exact v2 digest. Editing the supplementary notes disabled authorized download. |
| Reopening | Fresh isolated Chrome profiles reopened both portable projects and recovered the blocked R4 draft and the authorized fixture history. Both passed a 390 px document-width check. The fixture package contained five valid payloads. The two round-tripped downloads matched their recorded SHA-256 digests. |

### Developer acceptance handoff

[Contract, limitations and manual checks](IMPLEMENTATION_SPECIFICATION.md) · [Synthetic draft](MVP/20/example.draft.json) · [Separate positive project](MVP/20/positive.jframework-project.json)

Studio does not authenticate local reviewer identities or certify that declared evidence is sufficient in practice. The readiness rules require explicitly structured verification declarations and remain conservative with missing adoption or technical evidence. Local project exports, external request and response bytes, and the real draft remain outside the repository changes. The preceding Chrome observations describe the initial engineering checks. Developer acceptance and stabilization follow the evidence recorded above. No commit, pull request or tag has been created.

## MVP 19 · Solution Design & AI Assistance

Studio v0.19.0 on `19-Solution-Design-AI-Assistance` starts at the released v0.18.0 tag. Developer acceptance and stabilization are complete at v0.19.0.

Business Requests and its plan items open a contextual Solution Designer. Request preparation combines the current semantic index, existing planning analysis and a recursive dependency snapshot. Each preparation has distinct IDs, model and planning digests and an inspectable export. Response imports validate identity, schema, uniqueness and the exact request file before attaching original bytes. Review history, developer alternatives and explicit plan references are independent of advisory content. Stale context blocks new decisions and incorporation. The portable manifest stores original files by digest and supports older snapshots without design records.

### Verification

| Check | Result |
| --- | --- |
| Automated | All 285 tests across 20 files passed with `npm test -- --watch=false`. The 277 prior tests and eight additional tests cover context and filtering, identity and byte binding, malformed files, unresolved IDs, comparison, manual entry and decision guards, dependency changes, package rejection and compatibility. |
| Production | `npm run build` passed at 0.19.0. |
| Chrome | Opened the local MVP 18 export, followed the individual item link, checked R4 and the saved technical question, prepared and exported the request, rejected a wrong digest and imported the bound synthetic fixture. Compared three alternatives and recorded a test preference for asynchronous delivery with a rationale. Incorporated it separately and saved a new local copy. |
| Portability | A new Chrome profile restored all three alternatives, the decision and link. The narrow viewport check at 390 px passed. The exported model, revision history and planning data matched the original. R4 stayed active. The original 13 artifact records matched exactly. All 15 payloads including request and response passed Base64, byte-size and SHA-256 checks. |
| Input | The local 1,497,204-byte R4 export retained SHA-256 `88c7f1d1e191c1685fb7015ba5cc0818e3575e20b07e8d234b67733a86cdd3a6` before and after the browser runs. Exports remained outside the tracked changes. |

The supplied local project calls the request **Dedicated Login Audit Database** and its item **Resolve technical decision**. Its question is “Which database technology and persistence strategy should be used for independent login auditing?” The test used the stored wording. The existing logging restriction retains its original scope. Extending controls to independent storage remains a proposed decision. The synthetic review establishes no research evidence, execution, semantic approval or implemented change. The Chrome run above used a synthetic fixture. The developer subsequently completed the independent acceptance below.

### Developer acceptance and independent project verification

The developer confirmed **5/5 functional groups passed** with an externally generated AI solution design response, developer review, incorporation into the Change Plan, stale-context detection and cross-browser project restoration.

The developer's independent JSON audit confirmed that R4 remained active and all four semantic revisions and the entire MVP 18 planning section were unchanged. All 13 original embedded artifacts were byte-identical. All 15 embedded artifacts passed Base64, byte-size and SHA-256 verification. The original AI request and response, all three alternatives and all three research findings survived the round trip. The model and planning integrity references and ALT-001 review and incorporation links were valid. Verification execution statuses were unchanged.

### Stabilization

The rendered regression test retains a nonempty follow-up rationale after recording a preference. It checks that both review and incorporation are enabled before the requirement edit and disabled afterward. Direct calls to both actions under stale context leave the original review and empty incorporation history intact. The item retains its original result. This strengthens one of the existing 285 tests. The stabilization rerun passed **285/285** across 20 files, including all 277 pre-MVP 19 tests. The v0.19.0 production build passed.

Potential follow-up work includes improving the comparison layout and reducing redundant context in large exports. Both remain outside this stabilization. The application behavior and contracts are unchanged.

### Protected artifact audit

The original workspace audit found **10/12** matches. The two MVP 10 files below had 163 and 879 extra carriage returns respectively. Expanding only the trusted LF line endings to CRLF in memory reproduced the entire original working copies. The exact cause of those earlier conversions is unknown. The system uses `core.autocrlf=true`, and all 12 explicit path rules override it with `-text` in both the working tree and index.

After verifying each index blob against the v0.14.0 trusted byte counts and SHA-256 values and the v0.18.0 release, the stabilization audit copied the two raw Git blobs directly to their working paths as binary buffers. The right column below gives the restored values. A fresh isolated checkout from the index preserved all original line endings, including mixed endings. Refreshing Git’s cached file metadata cleared the two stale status entries. The index blobs, checkout configuration and attributes stayed unchanged. No other paths were normalized.

**Final result:** all 12 protected artifacts matched their expected byte counts and SHA-256 digests in the working tree, index, isolated checkout and release. No discrepancies remain.

| File | Before restoration · bytes and SHA-256 | Restored and trusted · bytes and SHA-256 |
| --- | --- | --- |
| `MVP/10/FEAT-001.model-generation-request.v0.1.json` | 116,214 · `51af277766cfa474ef23a16ccec1e39c6535ed8f11385e1e8d3fe16d6edc0113` | 116,051 · `5302c97bdebf2e86e33347c09ca7947436766773caf67180e5795b5e603c381c` |
| `MVP/10/FEAT-001.model-generation-response.v0.1.json` | 34,304 · `f4e84f64389a899386843738dafd0698f2b3e127918eec0c4cf770926629ce00` | 33,425 · `cf0ea6313b40bcf5735b869849d09bf3ef72b970690843966706964923b5bd5f` |

[Manual acceptance, response fixture and local contract](SOLUTION_DESIGN.md)

## MVP 18 · Business Request & Change Planning

Studio v0.18.0 starts from the released v0.17.0 baseline (`e058369`) on `18-Business-Request-Change-Planning`. Business Requests adds structured request intake, explicit lifecycle decisions, revision-bound change planning, model-backed context, research records and contextual designer navigation.

The active project owns the planning extension. Typed references resolve through the current semantic index. The existing dependency projection and Change Impact engine supply declared relationships, computed paths, unresolved information and verification review candidates. The developer selects affected declarations, states the intended outcome and decides which potential effects matter. Existing model text and evidence remain authoritative.

The existing designers support linked drafts for an eligible rule replacement and a new target workflow. A linked evolution binds the BRQ, PLAN and ITEM IDs into the existing request identity. Successful controlled adoption supplies the governing decision and historical revision. Other semantic operations remain pending. A revision change blocks linked work until explicit review and revalidation. Research, implementation and functional verification remain separate developer responsibilities.

| Validation | Observed result |
| --- | --- |
| Automated regression | All 277 tests passed in 20 files, including all 266 inherited tests and 11 additional cases. Coverage includes lifecycle and readiness, stable IDs, rendered plan creation, structural relationships and evidence, dependency cycles, handoff eligibility, stale binding, portable persistence, invalid imports, adoption provenance and restore. |
| Production build | `npm run build` passed at v0.18.0. |
| Protected references | All 12 protected FEAT-001 artifacts matched the trusted release-table SHA-256 digests and byte counts in the working tree, index and released v0.17.0 blobs. Git text conversion remained disabled for these paths. |
| Historical projects | Chrome opened the original v0.15.0 R2, v0.16.0 R3 and v0.17.0 R4 projects. Each restored its correct active revision and opened the new workspace with an empty request library. |
| FEAT-001 impact | On WpfAlbasBook Login R4, Chrome recorded **Dedicated Login Audit Database**. WF-001, STEP-008 and BR-003 were selected using the model catalog. The current logging constraint, DI-002, TEST-007 and declared source evidence were present. Studio kept the audit content, event selection and storage failure questions open. |
| Planning and handoff | The plan held four items covering an added rule, a new target workflow, review of existing verification, and an unresolved audit persistence decision. Chrome opened a linked target workflow draft. A separate disposable check focused an existing rule draft, a verification scenario, Change Impact Analysis and Developer Intent. Undo and Redo required explicit revalidation. |
| Fresh-session check | A second isolated Chrome profile reopened the exported snapshot and recovered the original request, plan, items, selected model IDs, unresolved questions, investigation status, lifecycle and designer context. Width checks passed at 1440, 390 and 320 px. |
| R4 integrity | Compared the complete exported model and artifact tables with the developer's R4 input. The project identity, R1–R4, active revision R4, prior reviews, embedded request and response bytes, and all 13 artifact SHA-256 digests and byte counts matched. All four items retained null adoption results. |
| Controlled traceability | A separate automated integration fixture used the existing rule provider. The item stayed unlinked during proposal, approval, review and a refused adoption. Authorized adoption produced a revision link and a validated decision association that survived project restoration. A fabricated result was rejected. |

The original R4 file retained SHA-256 `4186f268d26bc4f6a9d7e65a9034160fb2a951b348344a15c93d06f7d36f9b20`. Planning alone produced zero semantic revisions. Audit database design, implementation, technical decisions and verification execution remain outstanding. [Business and planning contracts](BUSINESS_REQUESTS.md) · [Project extension](PROJECT_PACKAGE_FORMAT.md#optional-planning-extension)

### MVP 18 manual acceptance

The developer completed final manual acceptance of Studio v0.18.0. **All five acceptance groups passed.**

| Acceptance group | Developer result |
| --- | --- |
| 1. Business request creation and lifecycle | Passed. The developer created the request and verified explicit lifecycle changes. |
| 2. Semantic change planning | Passed. The developer verified model references, all four plan items and their dependencies. Independent JSON inspection confirmed that every dependency resolves and the graph is acyclic. |
| 3. Solution assessment and technical research | Passed. The developer distinguished known solutions from unresolved clarification and research questions. |
| 4. Contextual designer navigation and dependency protection | Passed. The workflow item depended on an intentionally unresolved business rule. The guard blocked draft creation as expected. The developer left that dependency open and did not manually create a linked workflow draft. The earlier Chrome handoff check used a separate eligible item. |
| 5. Project persistence and independent integrity verification | Passed. The developer saved the FEAT-001 project and reopened it in a second browser. The business request and all four items persisted, with R4 still active. |

The developer's independent audit verified the exact byte counts, Base64 contents and SHA-256 digests of all 13 embedded artifacts. All four revisions and all seven verification execution statuses were unchanged. Planning introduced no semantic changes or resulting revisions.

The final v0.18.0 rerun passed all 277 automated tests across 20 files and the production build. The repository audit verified the expected sizes and SHA-256 digests of all 12 protected FEAT-001 files against the released integrity table. The acceptance export stays local to the developer's workspace.

#### Reproduction guide

1. Open the verified R4 snapshot in **Projects**. Create **Dedicated Login Audit Database** in **Business Requests**. Use the independent audit rationale, confirm FEAT-001, and explicitly move from Draft to Under analysis.
2. Choose **Prepare Change Plan → Select elements**. Select WF-001, STEP-008 and BR-003. Inspect the sensitive-data logging rule, governing decision, evidence and existing verification scenario. Compare declared relationships with calculated review candidates.
3. Record the event selection, permitted audit content and storage outage questions. Add proposals for a business rule and target workflow, review TEST-007 and record an unresolved technical persistence decision with its research state.
4. Make the workflow item depend on the proposed business rule. Leave the rule unresolved and confirm that Studio blocks the linked workflow draft. Inspect the contextual verification and impact links and return to the plan. Keep the research question open.
5. Save the project. Open the download in a fresh browser session and check that all four items, stable IDs, questions, notes and status return with R4 active. Undo to R3 and confirm revalidation is required. Redo to R4 and review the explicit revalidation step.

## MVP 17 · Visual Workflow Designer

Studio v0.17.0 adds **Workflow Designer** on branch `17-Visual-Workflow-Designer`, based on v0.16.0 release commit `37fc6a5aebebddf93a651779adcf841ad6c5cee7`. The released baseline passed all 258 existing tests.

The designer reads the active model's `behaviourModel.workflows`. Legacy activities keep their declared ordering, descriptions, source evidence and exception declarations. Newly authored workflows use stable Start, Activity, Decision and End nodes with directed, condition-labeled transitions. The draft and diagram positions remain session-local.

The shared semantic index and Change Impact engine resolve rule and decision references and identify verification review candidates. The existing evolution coordinator validates the exact draft through Developer Intent approval, deterministic reconciliation, candidate review and controlled adoption. The new provider adds the authored workflow and its approved decision to the exact adopted baseline. The project keeps format 0.1 and restores the exact artifact lineage.

| FEAT-001 acceptance | Result |
| --- | --- |
| Legacy WF-001 | Chrome displayed nine activity entries, their declared sequence and the separate exception handler. Source evidence and the declared handler were inspectable. |
| Target Remember Login workflow | Six nodes and six explicit transitions, with Yes and No branches. BR-002 exposed DI-003 revision 3, direct review candidates TEST-005 and TEST-006, and indirect candidate TEST-002. The workflow retains the username-only rule and the password and authentication token restrictions. |
| R3 to R4 | Adoption added only the target workflow and DI-004 revision 3. Traceability covered both changes. The final project retained the exact R1–R3 revisions and all nine embedded artifacts from R3. All 13 R4 artifacts passed Base64, byte count and SHA-256 checks. |
| Verification and project restore | Both historical **Needs correction** assessments and their complete notes were preserved. All execution statuses remained unestablished. A fresh Chrome profile restored R4, its model references and provenance, and supported Undo to R3 and Redo to R4. Chrome checked the canvas and responsive layout at 1440, 390 and 320 px. |
| Earlier project compatibility | Chrome opened the original v0.15.0 project at R2 with its adoption provenance and the final v0.16.0 project at R3 with its historical verification notes. |
| Protected references | All 12 protected FEAT-001 artifacts matched the trusted byte counts and SHA-256 digests in the working tree, Git index and v0.16.0 baseline. |

All 263 automated tests passed across 18 files, including the 258 existing tests and five additions for workflow validation, scoped reference resolution and rendered R3-to-R4 adoption and restore. The production build passed at v0.17.0.

MVP 17 creates new acyclic target workflows on an adopted project revision. Branch conditions are developer-authored labels. Functional semantics, verification execution and approval of the model or implementation remain unestablished. Workflow drafts and layout edits remain session-local. Adopted target workflows require a Studio version that supports the new provider. [Workflow model contract](VISUAL_WORKFLOW_DESIGNER.md)

### MVP 17 final stabilization

The developer completed all six functional acceptance groups. The independent R4 audit verified the byte counts and SHA-256 digests of all 13 embedded artifacts. R1–R3 and all nine earlier artifacts remained byte-for-byte unchanged. R4 contained exactly two semantic additions, and project restoration passed in a second browser.

| Finding | Resolution |
| --- | --- |
| IMP-001 · Legacy activity sequence | Dashed, directional connectors show adjacent entries in the declared legacy activity list. Solid arrows continue to show explicit transitions. The legend explains both. WF-001 has eight dashed connectors between its nine activities. Its separate exception handler has no connector. |
| IMP-002 · Layout readability | Compact ranks and distinct branch lanes bring the six-node Remember Login workflow into view at a readable scale. Revised node dimensions, stronger branch labels and tighter fit margins improve legibility. Zoom, pan, selection and automatic layout remain available. |
| IMP-003 · Editor display | Expand Canvas and Full Screen keep the same diagram and draft mounted. Return to Normal View restores the regular workspace. The Workflows and Inspector panels can be collapsed independently, and Go to Inspector exposes and focuses the inspector at any width. The diagram responds to container resizing while preserving manual zoom and the centered model position. |

All 266 automated tests passed across 19 files, including all 263 existing tests and three stabilization regressions. The production build passed at v0.17.0. All 12 protected FEAT-001 artifacts matched their trusted byte counts and SHA-256 digests in the working tree and Git index.

Chrome opened the developer's `WpfAlbasBook.jframework-project-R4.json` directly. At 1440 × 900 in the normal editor, Fit to View rendered the six-node workflow at 1.19×, with approximately 17 px node text and 16 px Yes/No labels. Browser checks covered zoom, pan, selection, layout reset, panel controls and expanded views at 390 px and 320 px. Chrome exercised native fullscreen and the in-page fallback when a later native request was denied. Switching display modes preserved the active draft, selected transition and element properties.

After these operations the saved project had the same active R4 revision, revision history and all 13 original artifact bytes. The input file itself retained SHA-256 `4186f268d26bc4f6a9d7e65a9034160fb2a951b348344a15c93d06f7d36f9b20`. Project format and semantic reconciliation contracts remain at their existing versions.

### Manual acceptance guide

1. In **Projects**, open the final v0.16.0 FEAT-001 project at R3. Open **Workflow Designer** and inspect **WF-001**, an activity's source evidence, and the separate exception handler. Confirm that only the ordered activities have dashed connectors and review the legend.
2. Select **New Target Workflow**, name it **Remember Login**, associate **BR-002**, and enter a rationale. Add **Start**, **Read Remember Login choice**, **Remember Login enabled?**, **Persist username only**, **Remove previously stored username**, and **End**. Connect Start to Read to the Decision. Connect **Yes** to Persist and **No** to Remove, and connect both activities to End. Record the password and authentication token restrictions in the workflow description.
3. Validate the structure and run impact analysis. Confirm DI-003 through BR-002, TEST-005 and TEST-006 in the direct group, and TEST-002 in the indirect group. Approve Developer Intent and prepare the candidate. Confirm two traced additions, inspect outstanding issues and verify that the two existing verification correction notes are present.
4. Assess the operative decision as **Accepted**, accept the candidate review, acknowledge outstanding issues, and authorize replacement. Adopt R4 and save the project.
5. Reopen the saved project in a fresh browser session. Select the target workflow and confirm the explicit branches, relationships and adoption provenance. In **History**, undo to R3 and redo to R4.
6. With the verified R4 project open, select an element and use **Fit to view**, zoom and pan. Switch through **Expand Canvas**, **Full Screen** and **Return to Normal View**, and collapse and reopen both side panels. Confirm that the inspector retains the selection and that the working revision stays R4.

### Final developer acceptance

The developer completed final manual acceptance of MVP 17 v0.17.0. All six functional acceptance groups passed, and the developer accepted all three stabilization improvements: legacy sequence connectors (IMP-001), compact layout and readable branch labels (IMP-002), and expanded and full-screen editor modes (IMP-003).

The independent R4 audit verified all 13 embedded artifact byte counts and SHA-256 digests. It confirmed byte-for-byte preservation of R1–R3 and all nine earlier artifacts, exactly two semantic additions in R4 and successful restoration in a second browser.

## MVP 16 · Semantic Feature Designer & Model Evolution Orchestration

Version 0.16.0 adds Feature Designer above the existing model, impact, intent, review, adoption and project workspaces. It reads the active model and its semantic index. The Model Store remains authoritative. Business rules are the supported change entry point, while the other semantic sections are available for inspection.

The original reconciliation request contracts bind comparison to an initial Candidate Review. MVP 16 adds an in-project evolution request envelope that binds to the exact adopted working model, project, revision and historical review. The previous request and review remain byte-exact. The shared Developer Intent history validator checks a new successor and retains earlier decisions. Shared reconciliation analysis then checks the exact deterministic candidate and trace coverage before the existing controlled adoption transaction can create a new revision.

The supported operation replaces the developer-authored statement within the rule's existing declared scope, changes its governing decision reference and appends the approved successor. Working model source facts, unrelated properties, verification scenarios, historical decisions and prior revision bytes are preserved. The provider does not interpret arbitrary natural language. The developer reviews functional consequences and verification needs.

The existing project package 0.1 format persists the complete ancestry and exact artifact bytes. Studio v0.16.0 opens projects from v0.15.0. Restoring a project that includes an evolution request requires a Studio version that supports its new request envelope. The associated project resolves the historical base for iterative review. The original standalone workflow retains its existing contracts.

| Verification | Result |
| --- | --- |
| `npm test -- --watch=false` | All 258 tests passed across 17 files, including the 250 regressions carried forward from v0.15.0. |
| `npm run build` | Production build passed at v0.16.0. |
| Acceptance | SEM-001 through SEM-026 verified across Chrome, automated workflow tests and the protected artifact audit. Chrome used the existing v0.15.0 WpfAlbasBook project and checksum-bound FEAT-001 files. |
| Reference artifact integrity | All 12 protected working-tree and index blobs matched their audited byte counts and SHA-256 digests. |

| Acceptance | Observed result |
| --- | --- |
| SEM-001 through SEM-007 | Opened the original v0.15.0 project, inspected R2 and all seven displayed semantic sections, and confirmed BR-002's DI-001 revision 13, source reference and direct TEST-005 and TEST-006 references. Draft and impact operations left the R2 model bytes unchanged. |
| SEM-008 through SEM-013 | Approved DI-003 revision 3, verified the request against the exact R2 model and review, and independently reviewed four traced changes. Source facts, unrelated properties, original evidence requests, unresolved questions and their review notes remained intact. The working model stayed at R2 throughout review. |
| SEM-014 through SEM-019 | Adoption stayed disabled before acknowledgment and authorization. Undo and Redo made an already-authorized proposal stale. Explicit authorization on a fresh proposal created R3. R1 and R2 remained byte-exact and history contained three revisions. Undo and Redo restored the expected models and adoption records. |
| SEM-020 and SEM-021 | Saved the 1,158,407-byte project and reopened it in a fresh Chrome profile. The restored R3 had 41 indexed elements and 23 resolved references, with no unresolved or ambiguous references. The project's prior and new review IDs and exact adoption artifacts remained available. |
| SEM-022 through SEM-026 | Rejected unsupported scope, discarded a rejected candidate and confirmed no new working revision in either case. The standalone Developer Intent, Reconciliation, Reconciliation Review and Adoption input paths still accepted the protected original artifacts. The protected reference audit covered all 12 files. |

The new tests exercise the rendered workflow, exact prior revision preservation, deterministic response tampering, foreign project binding, cancellation, stale authorization, carried-forward evidence and review-only verification assessments. A second mutation cycle in the restored project also passed in the automated suite. Chrome exercised the final workflow at 1440, 390 and 320 px.

Implementation changes include the Feature Designer route, presentation and orchestration service, a project-bound request and deterministic reconciliation provider, shared adoption proposal preparation, and narrow adaptations to review, revision provenance and project restore. The existing Project Workspace and Adoption Workspace display the preserved review context. Version manifests, navigation, README, architecture and project package documentation were updated.

### MVP 16 final stabilization

The developer completed all 13 manual acceptance groups, including the integrated FEAT-001 evolution from R2 to R3. Independent inspection of the original exported R3 project verified canonical Base64, exact byte counts and SHA-256 digests for all nine embedded artifacts. The five artifacts already in the R2 package and the R1 and R2 revisions and adoption records were unchanged. Comparing the R2 and R3 models found one addition, three modifications and zero removals. The added successor and all three BR-002 modifications (the statement and the governing decision ID and revision) were covered by traceability.

| Finding | Resolution |
| --- | --- |
| IMP-001 · Relevant scope | The proposal form displays the selected rule's exact scope as read-only and submits the value from the model. The service still rejects altered scope, and the form explains why a rule without declared scope is unsupported. |
| IMP-002 · Verification Review | The shared impact analysis places TEST-005 and TEST-006 in the direct group and TEST-002 in the indirect group for BR-002. Other scenarios remain available. Each row shows its description, declared status, historical governing decision and revision, relationship, assessment and note. Assessments and notes are stored in the existing review artifact and restored with the project. |
| IMP-003 · Successor scope | The original provider used the rule scope in the request only and left the successor field empty to avoid declaring a scope change. The edited successor snapshot now copies the exact validated scope into `scopeTarget` before approval and candidate generation. Existing scope-change proposals and historical verification bindings are preserved. Previously exported R3 packages retain their original bytes and pass validation against their original manifest, request identity and deterministic response. |

All 258 automated tests passed across 17 files, including all 257 existing tests. The production build passed. Chrome opened the developer's original R3 package, then ran the stabilized workflow from the original R2 project. It confirmed the exact read-only scope, direct and indirect grouping, scenario context, preservation of historical bindings, and the scoped approved successor. Candidate acceptance and separately authorized adoption succeeded with a recorded verification correction. The resulting package passed all nine artifact checks and retained the five original artifacts. A fresh Chrome profile restored R3, the correction note, prior history and Undo and Redo. All 12 protected FEAT-001 reference artifacts matched their expected byte counts and SHA-256 digests in the working tree and Git index. Studio remains at v0.16.0 and the project package remains format 0.1.

Deterministic reconciliation supports statement replacement within an existing declared scope. Structural relationships identify scenarios for developer review. Functional execution and model and implementation approval remain unestablished. Adoption still requires acknowledgment of outstanding issues and explicit replacement authorization.

### Final developer acceptance

The developer completed all 13 original manual acceptance groups, reviewed IMP-001 through IMP-003, and approved MVP 16 for release as v0.16.0.

| Final R3 audit | Result |
| --- | --- |
| Embedded artifacts and history | All nine artifacts passed Base64, exact byte count and SHA-256 validation. R1 and R2 remained byte-for-byte unchanged, and all five original embedded artifacts were preserved. |
| Successor scope | DI-003 retained the exact `scopeTarget` value `Remember Login`. |
| Verification review | TEST-005 and TEST-006 retained their **Needs correction** assessments and complete developer correction notes. Verification execution status remained unestablished for every scenario. |
| Model comparison and traceability | One addition and three modifications accounted for the complete R2-to-R3 change. Traceability covered all four changes. |

The audited local export, `WpfAlbasBook.jframework-project-R3-final.json`, measured 1,158,919 bytes with SHA-256 `82a51869c5aa7f1543cdf004140cb723677680d843540b9ba81ccfbdd97a25f1`. Finalization also verified the expected byte counts and SHA-256 digests of all 12 protected FEAT-001 reference artifacts in the working tree and index.

### Manual acceptance guide

1. In **Projects**, open the existing v0.15.0 FEAT-001 project. Confirm R1 and R2 in History, with R2 active and its adoption provenance available.
2. Open **Feature Designer**, inspect the semantic sections and select **BR-002 · Target Remember Login persistence**. Verify that DI-001 revision 13 governs it, BR-001 is resolved, and TEST-005 and TEST-006 retain their declared verification status.
3. Use **Propose Requirement Change**. Retain the complete requirement and append `Never persist the authentication token through the Remember Login mechanism.` Enter the rationale and confirm the read-only **Remember Login** scope. Create the draft and run **Analyze Impact**. Inspect TEST-005 and TEST-006 as direct verification candidates.
4. Choose **Approve Developer Intent**, then **Prepare Reconciled Candidate**. Inspect the base identity, successor DI-003 revision 3 and its **Remember Login** scope, previous DI-001 revision 13, model differences, trace coverage and evidence context. Confirm TEST-005 and TEST-006 are direct, TEST-002 is indirect, and other scenarios remain inspectable. Record a verification assessment and note, then confirm R2 is still active. Assess the operative decision as **Accepted** and choose **Accept Candidate Review**. Verification assessments record review only.
5. Confirm adoption is disabled before acknowledgment and authorization. Acknowledge the outstanding issues, explicitly authorize R2 replacement, and choose **Adopt as Working Revision**. Confirm R3, the exact revised statement and governing successor, and the retained R1 and R2 provenance. Undo to R2 and redo to R3.
6. Save the project from Feature Designer. Open it in a fresh Studio session and confirm R3, all three revisions, the earlier and new adoption records, the saved assessment note, and available Undo and Redo. Pending approvals should be absent.
7. Discard a draft or reject a candidate and confirm no new working revision. Prepare another proposal, change the active revision through History, and confirm the proposal stays stale even after returning to the earlier revision.

[Semantic Feature Designer architecture and evolution contract](SEMANTIC_FEATURE_DESIGNER.md)

## MVP 15 · Project Workspace & Persistence

Version 0.15.0 adds the Project Workspace under Projects. A developer can create an empty project or use the current working model, save a verified portable JSON snapshot, and resume work by opening it in another Studio session. The Model Store remains authoritative for the active model and history. Project import validates the entire snapshot before replacing state. It restores the original revision IDs, parents, branches, active pointer and Redo path directly.

Project format 0.1 uses canonical Base64 for exact bytes and stores identical payloads once by SHA-256. Each adopted revision retains its exact model, review, reconciliation request and response. Existing validators recheck the package chain and compare the record with the adopted model, parent and historic authorization. Exporting a working project preserves those records and leaves the working revision unchanged.

| Check | Result |
| --- | --- |
| `npm test -- --watch=false` | 247 tests passed across 16 files, including 19 new project regressions. The existing Projects navigation test now checks the implemented workspace. |
| `npm run build` | Production build passed at v0.15.0. |
| Protected FEAT-001 artifacts | All 12 working-tree and index blobs matched the v0.14.0 SHA-256 anchors and byte counts. Their effective `-text` attributes remained in place. |

| Chrome acceptance | Observed result |
| --- | --- |
| PRJ-001 and PRJ-002 | Created, saved, closed and reopened an empty project. Created a project from the imported FEAT-001 model and checked that R1 retained its exact bytes and timestamp. |
| PRJ-003 and PRJ-004 | Saved a candidate adopted as R1 in an empty project. Saved a separately authorized replacement as R2 with the original FEAT-001 R1 preserved. |
| PRJ-005 through PRJ-008 | Opened the package in a fresh Chrome profile. Verified R2, its original adoption and review IDs, exact R1 after Undo, and exact R2 and provenance after Redo. Reopened a snapshot saved while undone and verified that R2 remained available through Redo. |
| PRJ-009 and PRJ-010 | Made an eligible controlled edit after restoring R2, saved R3, and reopened the complete history. Verified the adopted model at 26,425 bytes and the original review at 343,238 bytes against both supplied SHA-256 anchors. |
| PRJ-011 through PRJ-013 | Rejected changed artifact bytes, an unsupported package version, a bad active pointer, duplicate revision IDs and an invalid parent. The open project and working revision were retained. |
| PRJ-014 and PRJ-015 | Displayed the original governing decision revisions, seven unresolved questions, evidence request tracking and pending execution status. Model Explorer, Reference Explorer, Dependency Graph, Change Impact Analysis and Controlled Model Editing worked after restore. The reconciled model retained 40 indexed elements and 20 resolved references. Reattaching the original analysis report restored the exact checksum match. |
| PRJ-016 through PRJ-018 | Declined closure of a project with unexported changes. Created, saved, closed, and reopened a project with browser networking disabled after load. Verified the Project Workspace at 1440, 390 and 320 px. |

The new tests exercise exact UTF-8 bytes, deduplication, record and graph validation, deterministic adoption export after separate approval, cancelled or invalid operations, save consistency, history branches and rendered Project Workspace controls. The Project Workspace signals a requested download. Studio cannot verify that the browser saved it durably.

External analysis report files, in-progress proposals, temporary approvals and view state are session-local. A reopened project retains the report locators and digest for reattachment through Analysis Explorer. Project packages are held in browser memory during preparation and import.

| Area | Changed files |
| --- | --- |
| Project package and workspace state | In `src/app/core/project/`, added `project-artifacts.ts`, `project-package.ts`, `project-persistence.ts` and `project-workspace-store.ts`. |
| Project UI and navigation | In `src/app/features/projects/`, added `project-workspace.ts`, `project-workspace.html` and `project-workspace.scss`. Updated `src/app/app.routes.ts` and `src/app/core/navigation.ts`. |
| Model history and provenance | In `src/app/core/model/`, updated `model-store.ts`, `model-revision.ts` and `model-adoption.ts`. Updated `src/app/core/ai-workspace/adoption/adoption-store.ts` and `src/app/core/evidence-package/evidence-package-store.ts`. |
| Working model and editing integration | Updated `src/app/features/model-explorer/model-explorer.ts` and `src/app/features/model-explorer/editing/model-transactions.ts`. |
| Regression tests | Added `src/app/core/project/project-package.spec.ts` and updated `src/app/app.spec.ts`. |
| Version and documentation | Updated `package.json`, `package-lock.json`, `README.md`, `ARCHITECTURE.md` and `IMPLEMENTATION_REPORT.md`. Added `PROJECT_WORKSPACE_DESIGN.md` and `PROJECT_PACKAGE_FORMAT.md`. |

[Project Workspace design](PROJECT_WORKSPACE_DESIGN.md) · [Project package format](PROJECT_PACKAGE_FORMAT.md)

### MVP 15 final stabilization

Final developer acceptance passed **15 of 15 manual checks**. All 13 original checks and both stabilization checks (IMP-001 and IMP-002) passed. The developer approved MVP 15 for release as v0.15.0.

| Finding | Correction and regression coverage |
| --- | --- |
| IMP-001 · Duplicate byte count | Project Workspace displays `474 bytes` once for a small package and retains `825.9 KiB · 845694 bytes` for a larger package. Two rendered tests check these exact labels. |
| IMP-002 · Revision History description | The page now explains that revision history is held in memory during the session and can be preserved by saving a project package. A rendered route test checks the full description. |

The complete automated suite passed **250 tests across 16 files**, and the production build passed. All 12 protected FEAT-001 working-tree and index blobs matched the v0.14.0 release SHA-256 digests and byte counts. Their effective `-text` attributes remained in place. Project package format 0.1, persistence behavior and model semantics remain as accepted.

## MVP 14 · Controlled Model Adoption

Version 0.14.0 adds Model Adoption to AI Workspace. Studio accepts a review package file or the current session’s explicitly approved review export, verifies artifact identities, and independently recalculates reconciliation findings. Developers prepare a revision-bound proposal, acknowledge outstanding issues, authorize adoption and commit it to the Model Store. Replacing an eligible working model requires separate authorization. The adopted revision retains the exact candidate JSON and an immutable adoption record. Undo and redo keep the adoption provenance associated with its revision. Adoption leaves final model approval, implementation readiness, production readiness and functional verification execution unestablished.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 220 tests passed across 15 files, including all 207 baseline tests and 13 new adoption tests |
| Chrome on Windows | MAD-001 through MAD-018 passed against the final production build using SHA-256-matched FEAT-001 artifacts |

| Acceptance | Observed result |
| --- | --- |
| MAD-001 through MAD-005 | Verified the review and candidate identities and inspected the provenance chain. Retained DI-001 revision 13 and DI-002 revision 17, seven open questions, six Open and one Deferred original evidence requests, and four original plus three added verification scenarios. Scenario assessments did not establish execution. |
| MAD-006 through MAD-008 | Rejected corrupt and inconsistent packages and blocked adoption when a governing decision needed correction. Import, inspection and proposal preparation left the working model and history unchanged. |
| MAD-009 and MAD-010 | Required explicit authorization to create revision 1 in an empty Model Store. Used the adopted model in Model Explorer, Reference Explorer, Dependency Graph and Change Impact Analysis. |
| MAD-011 through MAD-015 | Previewed an eligible replacement and required replacement authorization to create revision 2. Blocked unrelated replacement, invalidated stale authorizations after an active model or input change, and prevented duplicate adoption. Undo restored the previous working model and redo restored the adopted revision and its provenance. |
| MAD-016 | Separately approved and downloaded the 26,425-byte working model and 351,613-byte adoption package. Reopened both and verified candidate bytes, review provenance and outstanding context. Repeated preparation produced identical bytes and identifiers. |
| MAD-017 and MAD-018 | All six reference and supporting files matched their original bytes after testing. Verified local review and export preparation with networking disabled and checked all seven tabs at 1440, 390 and 320 px. |

The supplied checkout had line-ending differences in three files. The review was 347,461 bytes instead of 343,238, the standalone candidate was 27,146 bytes instead of 26,425, and the request was 202,196 bytes instead of 202,029. The response was already byte-exact. Chrome used temporary copies that matched the declared review and candidate SHA-256 digests and the review’s embedded request identity. Studio validates the bytes it receives and rejects the altered review because its embedded artifacts fail checksum validation. The original files were left untouched.

An active model with a declared feature ID must match the candidate’s feature ID to qualify for replacement. For the legacy FEAT-001 working model, which lacks an ID, eligibility requires both the exact declared feature name and the exact source baseline checksum. The complete adoption package carries the review context needed to resolve envelope-specific references in the standalone model. Session history and adoption records use the existing in-memory Model Store.

The implementation adds the adoption validator, session store, export and lazy Angular workspace. It integrates with Model Store and Revision History, shares the existing review manifest and comparison logic, and updates routing, documentation and version manifests. Adoption tests extend `reconciliation-review.spec.ts` with package, lifecycle and rendered interaction coverage.

[Model adoption design](MODEL_ADOPTION_DESIGN.md) · [Adoption package format](MODEL_ADOPTION_PACKAGE_FORMAT.md)

### MVP 14 final stabilization

| Item | Root cause and correction |
| --- | --- |
| BUG-001 · FEAT-001 references | The shared semantic index recognized legacy fields and collections only. It now classifies verification scenarios and developer decisions and resolves the declared basis, governing decision, rule source, decision target, model location, related decision and scope change links. Governing links require the exact decision revision. Reference Explorer, Dependency Graph and Change Impact Analysis use the same results. Controlled Model Editing protects the decision records and governing links and revalidates positional targets before committing an edit. |
| IMP-001 · Studio version | The shared footer contained only static text. It now reads `package.json` through the application build and displays **JFramework Studio · v0.14.0** across workspaces. |
| IMP-002 · Artifact integrity | With Windows Git line-ending conversion enabled and no repository exceptions, both checkout conversion and earlier index normalization could change checksum-bound bytes. Explicit `-text` entries cover the named FEAT-001 files in MVP 10–14. Ordinary source files keep their normal Git line-ending behavior. Studio’s import validation remains byte-based. |

The production build passed. All 228 automated tests passed across 15 files. Eight new tests cover the original FEAT-001 artifacts, incoming and outgoing links, exact decision revisions, missing and ambiguous targets, malformed declarations, evidence and provenance exclusions, historical context, cycle traversal, safe editing, rendered graph and impact navigation, and the footer.

Chrome imported the original review and rejected a copy with one space inserted in the embedded reconciliation response. After adoption, Reference Explorer showed 40 indexed elements, 20 recognized and resolved references, and zero unresolved or ambiguous references. Dependency Graph exposed TEST-005 → BR-002 and TEST-005 → DI-001 revision 13. Change Impact listed TEST-005 and TEST-006 as verification candidates without establishing execution. Chrome also checked exact exports, authorized adoption as R1 and replacement as R2, Undo and Redo, and the shared footer at 1440, 390 and 320 px.

| Reference artifact | Exact bytes and SHA-256 | Git index and working copy |
| --- | --- | --- |
| MVP 13 reconciliation review | 343,238 · `e2dbe486f62d4d5001447b9406b68a436e15eba2e68ddecaf7841b45ce384677` | Working copy matches. Index holds 340,867 bytes with SHA-256 `d1ff2f87e3ff534db852fdf792547952cf9c0f22116a627da74da0cc360c580d`. |
| MVP 13 reconciled candidate | 26,425 · `7ebd0128ce412154f023b70a822d8f5cdc484fdb70fa963693d65af9cfaf7467` | Index matches. Restored the working copy directly from that verified blob. The downloaded working model matches the same SHA-256. |
| MVP 12 and 13 reconciliation request | 202,029 · `48fb2b3e4045a28fd68fd684004aaa74b9e0b6a6863e98a8d88f2cd6e9c0fe3f` | MVP 12 working copy matches. Both index copies contain 199,658 bytes with SHA-256 `7ceebb0aa889016e0f58bb6947aeb807e415f3e4c7548bb3b80846453d5912b8`. The MVP 13 working copy has 202,196 bytes and also differs. |
| MVP 13 reconciliation response | 38,424 · `e5bdd443b1a6725f85bd5f3c725a37e1bfcdab08a66ccf00eb00d1b2c067a531` | Index and working copy both match. |

Earlier cross-checks against the downstream package identities show that the two MVP 10 index blobs match their declared hashes, while the Windows checkout copies differ. The exact MVP 11 standalone candidate, candidate review and developer intent working copies match their downstream declarations, while their index blobs differ. Those files were preserved. To restore an affected index entry, use an original export or a retained copy that matches its authoritative size and SHA-256. Copy that file as bytes to the named path, verify the on-disk digest, then stage that path with the new attributes and verify its indexed blob. The exact MVP 13 review already exists in this working tree, and the exact MVP 12 request is also a verified source for the MVP 13 request. Fresh checkouts of the current commit still receive the older blobs until the verified copies are recorded. No artifacts were reserialized, staged or regenerated for this stabilization.

Reference recognition remains limited to the documented relationship structures. An identity-free scope-change proposal has a source location and an incoming reference on its target, while the graph requires an indexed source node. Change Impact flags positional removals for review because array positions can shift. Controlled Model Editing validates the actual new bindings before commit.

Stabilization changed the shared model rules and index (`reference-rules.ts`, `semantic-index.ts`, `element-index.ts`, `model-location.ts` and `json-model.ts`), its candidate inspection caller (`candidate-inspection.ts`), the dependency views and impact engine, and the controlled editor’s candidate preparation, validation and edit policy. The footer is in `footer.ts`. Tests are in `semantic-index.spec.ts` and `app.spec.ts`. Repository and documentation changes are in `.gitattributes`, `REFERENCE_ANALYSIS.md`, `MODEL_GENERATION_PROFILE.md` and this report.

[Reference recognition rules](REFERENCE_ANALYSIS.md) · [Git attributes](.gitattributes)

### MVP 14 final repository integrity

Studio remains at v0.14.0. The final audit read raw Git index blobs with `git cat-file blob` and compared SHA-256, byte counts and exact bytes with independently verified originals. The audit started with the two MVP 13 anchors from the acceptance brief and followed their downstream provenance through the reconciliation request, developer intent and candidate review. The previous manual export digest and embedded review and candidate identities verified the MVP 14 adoption package.

The pre-restoration discrepancies are listed here. The exact expected values are in the next table. All other protected paths already matched.

| Repository path | Initial working tree bytes and SHA-256 | Initial index bytes and SHA-256 |
| --- | --- | --- |
| `MVP/10/FEAT-001.model-generation-request.v0.1.json` | 116,214 · `51af277766cfa474ef23a16ccec1e39c6535ed8f11385e1e8d3fe16d6edc0113` | 116,051 · `5302c97bdebf2e86e33347c09ca7947436766773caf67180e5795b5e603c381c` |
| `MVP/10/FEAT-001.model-generation-response.v0.1.json` | 34,304 · `f4e84f64389a899386843738dafd0698f2b3e127918eec0c4cf770926629ce00` | 33,425 · `cf0ea6313b40bcf5735b869849d09bf3ef72b970690843966706964923b5bd5f` |
| `MVP/11/FEAT-001.candidate-model.json` | 21,074 · `6b00ef9cf66aef0a5551bca43374b09521f2a61aa32c5aba509ddaf81db0186e` | 20,504 · `efbe06e5981b0d1f779130e77175aa737a79cd1e2568d05f29c2ce8576eae1db` |
| `MVP/11/FEAT-001.candidate-review.v0.1.json` | 157,552 · `2328697c28363b217f5142dc1362754b6559b250d94d664887427b70d346b533` | 156,252 · `8fb46df4a58ac8fab3eb949266ce50ae558c51cb50af0d11bfadcd88cdc82271` |
| `MVP/11/FEAT-001.developer-intent.v0.1.json` | 192,193 · `9f11b7dd079d77ca37a4301c6b545719e6e4f96998dedf2e497a6718cc0e5fb5` | 189,821 · `94a804aa4d5b071c35dbd098961da0f3012041e4875857ee4b266f1a27b23454` |
| `MVP/12/FEAT-001.model-reconciliation-request.v0.1.json` | 202,029 · `48fb2b3e4045a28fd68fd684004aaa74b9e0b6a6863e98a8d88f2cd6e9c0fe3f` | 199,658 · `7ceebb0aa889016e0f58bb6947aeb807e415f3e4c7548bb3b80846453d5912b8` |
| `MVP/13/FEAT-001.model-reconciliation-request.v0.1.json` | 202,196 · `aa8e2b16b9d310be7bc9fdcba95e64770b4c3fd1f53954f273ea0dd4d474d5af` | 199,658 · `7ceebb0aa889016e0f58bb6947aeb807e415f3e4c7548bb3b80846453d5912b8` |

The two MVP 10 working copies were restored from the independently verified originals in `C:/TEST-JFRAMEWORK/WpfAlbasBook/MVP`. The MVP 13 reconciliation request was restored directly from the verified MVP 12 working copy. The three MVP 11 working copies and the MVP 12 request already contained the expected bytes. Only the five index corrections were staged. The existing `.gitattributes` was verified in the working tree and index and had no staged change.

| Repository path | Expected bytes and SHA-256 | Final working tree | Final Git index | Effective Git text attribute | Trusted provenance | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `MVP/10/FEAT-001.model-generation-request.v0.1.json` | 116,051 · `5302c97bdebf2e86e33347c09ca7947436766773caf67180e5795b5e603c381c` | Matches expected | Matches expected | `-text` | Original archived generation request | Working copy restored |
| `MVP/10/FEAT-001.model-generation-response.v0.1.json` | 33,425 · `cf0ea6313b40bcf5735b869849d09bf3ef72b970690843966706964923b5bd5f` | Matches expected | Matches expected | `-text` | Original archived generation response | Working copy restored |
| `MVP/11/FEAT-001.candidate-model.json` | 21,074 · `6b00ef9cf66aef0a5551bca43374b09521f2a61aa32c5aba509ddaf81db0186e` | Matches expected | Matches expected | `-text` | Developer intent candidate SHA-256 and exact candidate-review slice | Verified and staged |
| `MVP/11/FEAT-001.candidate-review.v0.1.json` | 157,552 · `2328697c28363b217f5142dc1362754b6559b250d94d664887427b70d346b533` | Matches expected | Matches expected | `-text` | Developer intent candidate review identity | Verified and staged |
| `MVP/11/FEAT-001.developer-intent.v0.1.json` | 192,193 · `9f11b7dd079d77ca37a4301c6b545719e6e4f96998dedf2e497a6718cc0e5fb5` | Matches expected | Matches expected | `-text` | Exact reconciliation request source intent identity | Verified and staged |
| `MVP/12/FEAT-001.model-reconciliation-request.v0.1.json` | 202,029 · `48fb2b3e4045a28fd68fd684004aaa74b9e0b6a6863e98a8d88f2cd6e9c0fe3f` | Matches expected | Matches expected | `-text` | Exact reconciliation review request identity | Verified and staged |
| `MVP/13/FEAT-001.model-reconciliation-request.v0.1.json` | 202,029 · `48fb2b3e4045a28fd68fd684004aaa74b9e0b6a6863e98a8d88f2cd6e9c0fe3f` | Matches expected | Matches expected | `-text` | Exact reconciliation review request identity and verified MVP 12 copy | Verified and staged |
| `MVP/13/FEAT-001.model-reconciliation-response.v0.1.json` | 38,424 · `e5bdd443b1a6725f85bd5f3c725a37e1bfcdab08a66ccf00eb00d1b2c067a531` | Matches expected | Matches expected | `-text` | Exact reconciliation review response identity | Verified |
| `MVP/13/FEAT-001.model-reconciliation-review.v0.1.json` | 343,238 · `e2dbe486f62d4d5001447b9406b68a436e15eba2e68ddecaf7841b45ce384677` | Matches expected | Matches expected | `-text` | Supplied SHA-256 and byte count | Verified |
| `MVP/13/FEAT-001.reconciled-candidate-model.json` | 26,425 · `7ebd0128ce412154f023b70a822d8f5cdc484fdb70fa963693d65af9cfaf7467` | Matches expected | Matches expected | `-text` | Supplied SHA-256 and byte count | Verified |
| `MVP/14/FEAT-001.adopted-working-model.json` | 26,425 · `7ebd0128ce412154f023b70a822d8f5cdc484fdb70fa963693d65af9cfaf7467` | Matches expected | Matches expected | `-text` | Adoption candidate identity and supplied SHA-256 and byte count | Verified |
| `MVP/14/FEAT-001.model-adoption.v0.1.json` | 351,613 · `aac6c11abde78de999ba97ec339af2c7457882e4f8056476d5685acd8585c435` | Matches expected | Matches expected | `-text` | Previously verified manual export with matching embedded review and candidate | Verified |

All 12 verified blobs remain byte-exact through Git’s checkout filter with `core.autocrlf=true`. The developer approved the five artifact corrections for v0.14.0. Earlier blobs remain in Git history.

Studio’s existing application validators passed on raw index bytes for the generation request and response, candidate review, developer intent, both reconciliation request copies, reconciliation response and reconciliation review. The generation artifacts matched their recorded identities, reconciliation independently validated DI-001 revision 13 and DI-002 revision 17, and the adoption package retained the verified review and exact adopted model identity. The review was valid both as a file and with the exact request and response supplied. The production build passed and all 228 automated tests passed across 15 files.

Accepted limitations remain in place.

- Three developer decision `evidenceReferences` remain unclassified.
- Two scope-change proposal references have no indexed source element for graph traversal.
- Structural dependency analysis does not establish semantic completeness or functional verification.

## MVP 13 · Model Reconciliation Review

Version 0.13.0 adds offline-capable local review of reconciliation requests and responses. Studio validates the association and operative revisions, calculates structural differences, checks traceability and protected source context, and records developer assessments separately. Candidate acceptance and exact export approval are independent. The active model and its revision history remain independent of review.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 200 tests across 15 files passed, including MVP 01–12 regressions |
| Chrome on Windows | Passed MRR-001 through MRR-018 against the supplied FEAT-001 pair |

| Acceptance | Observed result |
| --- | --- |
| MRR-001 and MRR-002 | Imported the 202,029-byte request and 38,424-byte response independently. Their exact SHA-256 digests and associated request ID matched the brief. Rejected incompatible response versions and mismatched request IDs |
| MRR-003 through MRR-005 | Calculated 15 additions, two modifications and no removals. Preserved original scope, source records and 35 original trace links. Displayed the two operative revisions and their reported applied outcomes |
| MRR-006 through MRR-009 | Rejected non-operative, duplicate and wrong-revision results, unresolved pointers, out-of-range evidence, missing coverage, unsupported trace claims and edits to protected scope. Two trace records covered all 17 effective changes. Inspected eight exact embedded report lines |
| MRR-010 and MRR-011 | Preserved seven unresolved questions and original tracking of six Open and one Deferred evidence request. Displayed four original verification scenarios and three proposed additions without establishing test execution |
| MRR-012 through MRR-015 | Recorded independent decision and verification assessments, blocked invalid acceptance, and required candidate acceptance and exact package approval before downloading. Reopened the 26,425-byte candidate and 342,602-byte review exports, checked original object contents and bytes, and observed approval invalidation after editing an assessment or replacing an input |
| MRR-016 and MRR-017 | Compared active model JSON and revision history around review. All ten reference files remained byte-for-byte unchanged. Verified loaded filenames, invalid replacement, close and same-file re-import |
| MRR-018 | Checked all eight tabs at 1440, 390 and 320 px with no horizontal page overflow |

The reference pair matched the brief without line-ending normalization. The implementation adds the reconciliation review domain, regression tests and lazy Angular feature, shares artifact import presentation across AI and Developer Intent workspaces, and reuses the MVP 12 request manifest and existing candidate and evidence validators. Structural trace coverage cannot decide semantic authorization. The standalone model retains envelope-specific references, so the complete package supplies the related provenance and assessments. No reference or generated artifact was added to Git.

[Review design and comparison rules](MODEL_RECONCILIATION_REVIEW_DESIGN.md) · [Review package format](MODEL_RECONCILIATION_REVIEW_PACKAGE_FORMAT.md)

### MVP 13 UI acceptance follow-up

| Defect | Root cause and correction |
| --- | --- |
| BUG-001 · Stale comparison inspection | The search, section and change-type handlers updated the list without checking the selected record. All three now clear a selection excluded by the updated results. Explicit navigation from other tabs still opens the requested value, including when a previous filter excludes it. |
| BUG-002 · Assessment dropdown restoration | On tab recreation, the native select value was assigned before Angular rendered its options. The browser selected the default option even though the assessment and note remained in session state. The options now bind selection directly to the stored per-record assessment. |
| BUG-003 · Repeated limitations | The Unresolved Issues and Review and Export views each rendered their source collections separately, with no presentation deduplication to reuse. Both now share an ordered, exact-text deduplication rule. Imported collections and export provenance are unchanged. |

The production build passed and all 207 automated tests passed, including seven new rendered regression cases. Chrome reproduced all three defects before the fix and verified them afterward with the unmodified FEAT-001 pair. The Unresolved Issues list went from 20 entries to 14. The exported review agreed with the restored assessments and notes, retained both original documents, and kept model approval, implementation readiness and verification execution unestablished. Chrome also checked approval invalidation, same-file session reset and preservation of the active working model.

Changed the reconciliation review component and template, the rendered regression tests in `reconciliation-review.spec.ts`, and this report. Version 0.13.0 and artifact validation, hashing and serialization remain in place.

## MVP 12 · Model Reconciliation Workspace

Version 0.12.0 adds local Model Reconciliation Request preparation under AI Workspace. The workspace validates an imported or approved-session Developer Intent Package, derives the operative boundary from individual decision approvals, and preserves the candidate, original scope, history, technical evidence and unresolved context. Request preparation and approval neither execute reconciliation nor change the working model.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 180 tests across 14 files passed, including MVP 01–11 regressions |
| Chrome on Windows | MRW-001 through MRW-013 passed against the final production build |

| Acceptance | Observed result |
| --- | --- |
| MRW-001 through MRW-003 | Imported the 191,120-byte exact reference without an open working model or Analysis report. Validated DI-001 revision 13 with BR-001, Q-003 and E-001 lines 234659–234666. Validated DI-002 revision 17 with TF-003, Q-006 and E-001 lines 234687 and 234701–234705. Calculated two operative decisions, one approved constraint, two scope changes, 30 history records and 35 original trace records |
| MRW-004 | Preserved seven unresolved questions, the two open question links on approved decisions, and the original evidence request tracking of six Open and one Deferred |
| MRW-005 and MRW-006 | Rejected malformed JSON, an unresolved candidate path, out-of-range evidence, mismatched request identity and inconsistent approval history. A valid withdrawal variant kept the Proposed decision and its scope proposal out of operative intent even after request approval |
| MRW-007 through MRW-009 | Inspected eight exact embedded report lines. Reopened the 200,957-byte local request and verified its unchanged nested intent package, original candidate, scope, revision references and unresolved context. The same input and configuration reproduced identical bytes and ID. Copy output checked with a clipboard stub matched the downloaded bytes and the preview size |
| MRW-010 | Configuration edits and replacements immediately revoked the prior request and approval. Rejected replacements left no exportable artifact |
| MRW-011 and MRW-012 | Prepared and downloaded the request while Chrome networking was disabled after the workspace loaded. The working model JSON, revision history and all eight original files matched their starting state |
| MRW-013 | Checked all seven tabs at 1440, 390 and 320 px with no horizontal page overflow |

The checkout had CRLF line endings in the outer intent document. For acceptance, the test restored LF only outside the embedded review in a temporary copy. Its 191,120 bytes matched the brief's SHA-256 `ae817c4c19f8130cf5c82d549f49fa79439b6f84a9e3789149f1a7c551f61a16`. No source artifact was edited. Studio always checksums the actual imported bytes and does not normalize the input. The original review, request and response digests remain declared when only embedded objects are available.

The change adds the reconciliation domain and tests, its lazy AI Workspace route and navigation, version manifests and updated documentation. History checks establish internal consistency rather than authorship. Valid evidence locations do not settle semantic conflicts. The request keeps unresolved issues visible, and the response contract leaves the candidate pending developer review. No reference or generated artifact was added to Git.

[Reconciliation design](MODEL_RECONCILIATION_DESIGN.md) · [Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md) · [Response contract](MODEL_RECONCILIATION_RESPONSE_FORMAT.md)

## MVP 11 · Developer Intent Workspace

Version 0.11.0 activates Developer Intent with an independently validated Candidate Review Package as its immutable context. Developers can inspect original AI questions and evidence-request tracking, create decisions from questions or candidate values, record constraints, and review and approve decisions individually. The exact approved intent export retains all decision states, unresolved questions, history and the complete reviewed context.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 159 tests across 13 files passed, including MVP 01–10 regressions |
| Chrome on Windows | Passed DIW-001 through DIW-013 with the supplied FEAT-001 artifacts |

| Acceptance | Observed result |
| --- | --- |
| DIW-001 and DIW-002 | Imported a byte-identical temporary copy of the supplied review. Validated its original package digest and candidate slice, displayed seven AI questions and preserved the original seven evidence-request reviews |
| DIW-003 through DIW-005 | Created the remember-login decision from its original question, entered rationale, and explicitly approved it. Confirmed the record was read-only while approved, withdrew approval, amended the rationale and approved the new revision |
| DIW-006 and DIW-007 | Approved a separate Security constraint. Created a draft from a selected candidate value, inspected six exact embedded source lines and linked the evidence. Reopened the context with the original report loaded and verified the source navigation was available |
| DIW-008 and DIW-009 | Required an explanation for deferral. Kept six unresolved questions visible throughout review |
| DIW-010 and DIW-011 | Reopened the 177,604-byte local export. Verified two approved decisions, one draft, the deferral, original question wording, complete review provenance and decision history. A later note change revoked export approval |
| DIW-012 | Compared all seven supplied reference files byte-for-byte before and after the checks |
| DIW-013 | Checked all six workspace tabs at widths of 1440, 390 and 320 px with no horizontal page overflow |

The intent domain and lazy feature were added under `core/developer-intent` and `features/developer-intent`. Existing request and candidate validation are reused. The shared trace resolver also validates explicit developer evidence links, and Model Tree exposes candidate occurrence selection. Routing, the navigation regression test, version manifests, README and architecture documentation were updated.

Decision approval and exact package approval are separate. A failed replacement retains the previous intent workspace. Successful replacement starts a fresh workspace after confirmation. The exported review digest identifies exact input bytes. Embedded request and response digests remain declared provenance. Scope checks are deterministic and natural-language reconciliation remains a developer task. The source branch already tracked the two supplied files in `MVP/11`. They were left untouched, and no new reference file or generated export was added.

[Workspace design](DEVELOPER_INTENT_WORKSPACE_DESIGN.md) · [Decision lifecycle](DEVELOPER_DECISION_LIFECYCLE.md) · [Intent package format](DEVELOPER_INTENT_PACKAGE_FORMAT.md)

## MVP 10 · AI Response Import and Model Candidate Review

Version 0.10.0 adds Candidate Review alongside request generation in AI Workspace. It imports the original request and agent response, independently validates both, and opens an isolated candidate tree with scoped reference diagnostics. Trace review resolves candidate locations and the embedded evidence, supports optional verification against the live report, and records developer assessments. Acceptance for further review enables standalone candidate and complete review package downloads.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 144 tests across 12 files passed, including MVP 01–09 regressions |
| Chrome on Windows | Passed ACR-001 through ACR-012 using the supplied FEAT-001 request and external agent response |

| Acceptance | Observed result |
| --- | --- |
| ACR-001 and ACR-002 | Imported both artifacts. Calculated 12 model root sections, 35 valid trace records, zero invalid traces, seven open questions, seven evidence requests, and zero blocking findings |
| ACR-003 through ACR-005 | Searched the isolated tree by a candidate ID, followed a trace link, and checked the selected candidate value and six exact embedded report lines with no original report open |
| ACR-006 | Verified the matching original report and followed the revision-bound Analysis Explorer link to the same original lines |
| ACR-007 | Detected a mismatched request ID, unknown evidence ID, out-of-range coordinates and unresolved model location in temporary in-memory variants. Each blocked acceptance |
| ACR-008 and ACR-009 | Read original agent questions, deferred an evidence request, recorded a Supported assessment, and verified that editing a review note revoked acceptance. Re-accepted the still-unapproved candidate |
| ACR-010 | Downloaded and reopened the 20,504-byte candidate JSON and 156,271-byte review package. Verified the full request and response, original candidate trace links, review decisions and unresolved limitations |
| ACR-011 | Compared the existing reference model's active JSON and revision history before and after the review and export |
| ACR-012 | Checked all seven review tabs at widths of 1440, 390 and 320 px with no horizontal page overflow |

The five external references and both pre-existing copies in `MVP/10` remained byte-for-byte unchanged. The workspace copies remain untracked and no downloaded review artifacts were added to Git. Request identity recomputation uses the MVP 09 inputs. It does not authenticate the agent or prove semantic support. Developer scope checks are deterministic field comparisons. Trace validity, report verification, manual assessments, model approval and implementation readiness remain separate.

Implementation changes cover the candidate-review domain, tests and lazy Angular feature, plus shared strict artifact parsing, reusable package validation and request identity calculation. Model Tree has an isolated display mode and the sidebar recognizes the nested AI Workspace route. The version manifests, README, architecture, response and workspace documentation were updated.

[AI response review design](AI_RESPONSE_REVIEW_DESIGN.md) · [Evidence traceability validation](EVIDENCE_TRACEABILITY_VALIDATION.md) · [Candidate Review Package format](CANDIDATE_REVIEW_PACKAGE_FORMAT.md)

## MVP 09 · AI Workspace and Model Generation Request Builder

Version 0.9.0 activates Input, Generation Configuration, Request Preview and Review and Export. The workspace validates a local MVP 08 package or snapshots the approved session export. It preserves the package, scope, developer notes, selection reasons, independent IDs, original locators, mappings and decoded evidence. The preview includes bounded 80-line evidence windows and the exact serialized request size. Full JSON copy and local download use the exact prepared artifact after developer approval.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 123 tests across 11 files passed, including existing MVP regressions |
| Chrome on Windows | AIG-001 through AIG-010 passed on the production build |

| Acceptance | Observed result |
| --- | --- |
| AIG-001 and AIG-002 | Used the approved MVP 08 package and verified its contents against the open report, then imported the same bytes from a local file selection and generated a request with the report closed and no model open |
| AIG-003 | Preserved the scope and developer notes, and all four selection IDs, reasons, locators and mappings. Three deduplicated content blocks covered 10,088 original lines and matched their original slices |
| AIG-004 | Rejected an unsupported package version and malformed JSON |
| AIG-005 and AIG-006 | Inspected the instructions, response contract and paginated evidence. The instructions-only action supplied the expected text through a test clipboard stub before approval. Editing configuration invalidated the previous approval and changed the prepared request ID |
| AIG-007 and AIG-008 | Approved and downloaded `WpfAlbasBook.Login.model-generation-request.v0.1.json`. Reopened the 448,591-byte file and verified it matched the copied JSON and reported byte size. The embedded package matched the complete approved 439,584-byte input after parsing |
| AIG-009 | Read both external reference files at the start and end and verified byte-for-byte equality |
| AIG-010 | Verified all four workspace views at 1440, 390 and 320 px with no horizontal page overflow, including the expanded preview |

The request ID is deterministic over the source package byte digest, exact configuration and format versions. Approval binds to the prepared object. Replacing or closing input clears the active package, additional instructions and approval immediately. Optional live report verification is presented in the UI and never added to the exported source identity. The browser keeps package parsing and serialization in memory. The browser scenarios exercised request generation, approval and export only. They made no AI service calls and produced no candidate model.

Implementation changes include the new `core/ai-workspace` domain and tests, the lazy `features/ai-workspace` page, the route and shell regression test, shared JFramework principle and SHA-256 helpers, and the application version in the npm manifest and lockfile. The README, architecture and evidence package documentation now describe the workflow.

[AI Workspace design](AI_WORKSPACE_DESIGN.md) · [Request format](MODEL_GENERATION_REQUEST_FORMAT.md) · [Model Generation Profile](MODEL_GENERATION_PROFILE.md) · [Response contract](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)

## MVP 08 · Feature Scope and Evidence Package Builder

Analysis now supports a model-independent feature scope draft and evidence capture from report headings, search results and line ranges. The package keeps selection reasons and exact locators, deduplicates selected text, and requires review and approval before local JSON export. Existing model and analysis views remain available.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 99 tests passed across 10 files, including MVP 01–07 regressions |
| Chrome on Windows | Verified the acceptance workflow on the 760,680-line report and checked widths of 1440, 390 and 320 px |

| Scenario | Observed result |
| --- | --- |
| A · Create scope | Created the Login feature scope without loading the JFramework model |
| B · Select view-model | Captured the recognized `LoginViewModel` class range |
| C · Select command | Captured the declared `Execute` method within the `LoginCommand` class |
| D · Select XAML | Captured the report's explicit Login XAML file section |
| E · Select a contained method | Captured a method after its enclosing class was already selected |
| F · Check overlap | Four ranges covered 11,486 line occurrences and 10,088 unique lines. The overlap count was 1,398 distinct lines |
| G · Preview and export | Inspected original text, approved the draft, and captured the local browser download payload in memory. Preview generation took 3.2 ms and the JSON was 439,497 bytes |
| H · Verify traceability | Verified all four locators and their mappings against three merged blocks. Every exported block matched its original text and contained only selected lines |
| I · Preserve the references | Verified both supplied files byte-for-byte unchanged. No package or reference artifact was added to the repository |

The generation time measures the local preview build for this selection. The single session-local draft is bound to one report checksum and a fresh review is required after edits or report changes. No acceptance deviations were observed. [Feature scope design](FEATURE_SCOPE_DESIGN.md) · [Evidence package builder design](EVIDENCE_PACKAGE_BUILDER_DESIGN.md) · [Evidence package format](EVIDENCE_PACKAGE_FORMAT.md)

### Evidence selection UX follow-up

Analysis Explorer shows live package selection state on outline rows, selected evidence ranges and search hits. Exact matches display **Added** and the selection IDs, with a separate removal action for each ID. Contained ranges show the tightest enclosing selection. Other intersections show **Partially covered**. Covered ranges can still be added as independent selections. Removing one ID preserves the other selections and their reasons. The indicators use the existing checksum-bound Evidence Package Store.

The production build and all 101 automated tests passed. New tests cover exact matches and duplicate IDs, full and partial coverage, checksum compatibility, non-cascading removal, and synchronization across Structure, Evidence and the package view. Chrome verified the controls with a synthetic report at 1440, 390 and 320 px.

## MVP 07 · Analysis Result Import and Evidence Explorer

Analysis Explorer imports local UTF-8 TXT reports in a worker. It preserves the original text, calculates SHA-256 from the original bytes, and offers a structural outline, searchable evidence ranges and bounded raw line windows. Model Explorer links declared evidence to the report after checksum and line-range verification.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed, including the analysis import worker |
| `npm test -- --watch=false` | 91 tests passed across nine files, including MVP 01–06 regressions |
| Chrome on Windows | Imported the 31,487,647-byte reference report, displayed 760,680 addressable lines, and verified the model baseline checksum |
| Evidence navigation | All 42 declared baseline locators produced verified links. Opening a locator displayed the exact original line text |
| Large report UI | Raw Analysis rendered 120 lines per window, capped the tested search at 300 matches with a truncation notice, and fit 1440, 390 and 320 px viewport widths |

The reference outline recognized one solution, four projects, 36 namespaces, 217 types, 744 methods, 132 constructors, 701 properties, 1,436 fields, 56 events, 4,080 method call summaries, 852 control flow sections, 852 data flow sections and 876 method source extraction sections. Headings are counted as emitted occurrences. The report did not supply a supported explicit project-reference count.

The final local Chrome run took approximately 468 ms from file selection to rendered overview, 48 ms for a search that reached the 300-line cap, and 42 ms for a no-match search across the report. Times include UI updates and vary by workload and browser. The line index occupied 3,042,720 bytes, in addition to the retained report text and outline.

Both reference artifacts were verified byte-for-byte unchanged and stayed outside the repository. The Roslyn Analyzer and the original application source were outside this implementation. See [Analysis result format](ANALYSIS_RESULT_FORMAT.md) and [Analysis import design](ANALYSIS_IMPORT_DESIGN.md) for parsing assumptions, bounds and limitations.

## MVP 06 · Controlled Model Editing

The editor supports source-backed scalar changes, scoped identifier renames with optional reference updates, and eligible subtree removal. It uses the existing impact engine and validates the actual candidate against occurrence-level reference outcomes before approval and atomic commit. Model Explorer shows working and original JSON and offers local export. History shows in-memory revisions, and undo and redo restore complete snapshots.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 81 tests passed across eight files, including MVP 01–05 regressions |
| Local Chrome | Acceptance scenarios A–F passed. The editor fit 1440, 390, and 320 px viewport widths |

| Scenario | Observed result |
| --- | --- |
| A · Modify name | Committed one changed location with zero new integrity errors |
| B · Rename without reference updates | Blocked with six newly unresolved references |
| C · Rename with reviewed updates | Committed one identifier and six reference declarations together with zero new integrity errors |
| D · Rename into an occupied identifier | Blocked with a scoped identifier conflict and reference resolution errors |
| E · Remove the referenced occurrence | Blocked with six newly unresolved references |
| F · Undo both successful transactions | Restored the exact original JSON text |

The reference was read from its original location, left unchanged, and kept outside the repository. Automated tests use synthetic models. See [Controlled model editing design](CONTROLLED_MODEL_EDITING_DESIGN.md) for scope, assumptions and download behavior.

## MVP 05 · Change Impact Analysis

Dependencies includes a third view for read-only proposals. It simulates scoped rename and subtree-removal resolution, preserves reference occurrences and shortest discovered paths, and presents distinct counts for integrity findings, direct and indirect candidates, verification candidates, and manual review. The Impact Graph reuses the existing canvas. It shows original declarations with impact annotations.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 67 tests passed, including MVP 01–04 regressions |
| Chrome on Windows | Imported the reference from its original location, simulated a rename, inspected the related elements and rendered Impact Graph, verified unknown coverage and reset, and checked widths of 1440, 390 and 320 px |

The MVP 05 branch was fast-forwarded to the existing MVP 04 merge before implementation. The Chrome scenario reported nine integrity findings, one direct candidate, four indirect candidates, zero verification candidates and ten manual-review findings under its selected scope. The reference stayed outside the repository and was left unchanged. Automated tests use synthetic data.

Assumptions include an identity-occurrence rename, subtree removal, and verification candidates based on explicit resolved paths. Property and intent-only proposals provide review candidates. The graph displays current references even when Overview reports hypothetical resolution differences. No known functional deviations remain. See [Change impact analysis design](CHANGE_IMPACT_ANALYSIS_DESIGN.md).

## MVP 04 · Graphical dependency visualization

Dependencies now contains Reference Explorer and Dependency Graph. The graph starts with a chosen focus and shows explicit indexed references with directed arrows, parallel edges, and labeled diagnostic endpoints. It supports depth, direction, filters, graph limits, node expansion, zoom, pan and navigation to the selected occurrence in either explorer. Its graph data is read-only and derived from the existing indexes.

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 58 tests passed, including MVP 01–03 regressions |
| Chrome on Windows | Verified the supplied model's drawn parallel edges, canvas node and edge selection, zoom, fitting, cross-view selection and layout at 1440, 390 and 320 px |
| Synthetic 6,000-element fixture | Generated and rendered 40 visible nodes and 39 edges under the default caps. Reported 5,960 locally encountered references hidden by the limits |

Cytoscape.js 3.35.1 adds one MIT-licensed package. The supplied model was read from its original location and was neither modified nor copied into the repository. Unsupported non-semantic links remain in Reference Explorer. No known functional deviations from MVP 04 remain. See [Dependency graph design](DEPENDENCY_GRAPH_DESIGN.md) for traversal assumptions, library tradeoffs, and measured timings.

## MVP 03 · Semantic model index and Reference Explorer

Dependencies now opens a searchable, filterable Reference Explorer with element details, directed references, diagnostics and source navigation into Model Explorer. The model stays read-only. Model Explorer adds readable status and size formatting, labeled frontend and backend technology values, and identity-aware tree labels.

The index is derived from the current snapshot in the existing Model Store. It distinguishes historical occurrences and duplicate locations. Typed references resolve within an exact category and context. Evidence, artifacts, lineage, external locations and unclassified candidates remain visible with their source locations. The unresolved historical references and limits of the checks are documented in [Reference analysis](REFERENCE_ANALYSIS.md).

### Verification

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 47 tests passed, including MVP 01 and MVP 02 regressions |
| Local Chrome on Windows | Imported the reference from its original location, checked desktop and compact layouts at 1440, 390 and 320 px, and exercised filtering, reference target navigation, JSON source selection and model closure |

The reference yielded 192 identity occurrences, 67 recognized semantic references, 65 resolved references, two unresolved references and zero ambiguous references. Synthetic tests exercise ambiguous targets and duplicate JSON properties. The supplied reference was left untouched and stayed outside the repository. No functional deviations from the MVP brief were identified.

## MVP 02 · Model import and inspection

Model Explorer now imports local UTF-8 JSON and provides Overview, Explorer, Statistics and Raw JSON views. Its application-level signal store holds the raw text and a source-backed, read-only JSON tree. Import failures retain the previous model. Closing a model clears it immediately and cancels any in-flight replacement. The existing Home page, shell and eight other planned feature routes carry forward.

### Verification

| Check | Result |
| --- | --- |
| `npm run build` | Production build passed on Node.js 24.24.0 and npm 11.21.3 |
| `npm test -- --watch=false` | 38 tests passed, including MVP 01 regressions and synthetic model tests |
| Local Chrome on Windows | Imported the supplied reference and verified Overview, 22 top-level sections, tree search and selection, statistics, raw text display and model closure. Checked for horizontal overflow at 1440, 390 and 320 px |

### Decisions and limits

- The importer uses `jsonc-parser` in strict JSON mode for a read-only syntax tree with source offsets. This preserves duplicate keys, numeric token text and unsupported fields in the inspection views. The original decoded input supplies Raw JSON and clipboard copy.
- Validation uses an object root, observed section names and optional metadata as structural hints. Unfamiliar object structures open with warnings. Formal schema and semantic validation are deferred.
- The reference has a feature label and no explicit application name. Overview shows the feature label as supplied. The reference stayed outside the repository and automated tests use synthetic files.
- The application retains the model in browser memory until it is closed, replaced or the page lifecycle ends. Browser verification covered Chrome on Windows.

See [Model structure analysis](MODEL_STRUCTURE_ANALYSIS.md) for the observed structure and [Architecture](ARCHITECTURE.md) for the counting rules.

## MVP 01 · Application shell and Home

### Delivered

- Standalone Angular 22 application with strict TypeScript and template checking, Angular Router and SCSS.
- Responsive light shell with a header, collapsible sidebar, current-page indication, main content and footer.
- Complete English Home page covering JFramework's purpose, eight planned capabilities, seven fundamental principles, the model workflow and controlled verification feedback, planned source integration, and the WpfAlbasBook Login migration proof of concept.
- Nine planned feature routes with their own URLs and a shared placeholder.
- Setup instructions, architecture notes and a reproducible npm lockfile.

### Verification

| Check | Result |
| --- | --- |
| Clean dependency installation from the lockfile | Passed using Node.js 24.24.0 and npm 11.21.3 |
| `npm run build` | Production build passed |
| `npm test -- --watch=false` | 15 tests passed, including initialization, Home and sidebar navigation, nine placeholder routes, the principles and the proof-of-concept content |
| Chrome production smoke check on Windows | Checked at 1440, 390 and 320 px. Verified Home and its active link, no horizontal overflow, compact navigation and a direct request for a feature URL |

The Home link initially lacked the current-page marker. Using a root URL for that link fixed exact route matching, and automated and browser checks both cover the marker.

### Decisions and limitations

- The sidebar collapses by default at 760 px and below. An unknown URL returns to Home. The optimized component stylesheet warning threshold is 7 kB to accommodate the responsive HTML and CSS diagrams.
- The migration results displayed on Home come from the supplied brief. The 15 backend tests cited there belong to the migration proof of concept. This MVP's separate 15-test suite covers the Angular application.
- npm 11 reported dependency install-script notices during the clean install. Build and tests passed under its default settings. Browser verification covered Chrome on Windows at the listed widths.
- No known build or test failures remain. Business functionality is deferred as specified in the MVP scope.
