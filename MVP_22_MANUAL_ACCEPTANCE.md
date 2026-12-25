# MVP 22 · Manual developer acceptance

Use Studio v0.22.0 over localhost or HTTPS. Keep **WpfAlbasBook.jframework-project-R4-MVP21.json** as a read-only input in your local MVP/21 folder. Record its file digest before starting. Use separate download folders for each profile. Do not enter real URLs, keys, credentials, login payloads or personal data into a proposal.

## Developer result · 5/5 original groups passed

The developer passed all five groups on the real R4 feature. The acceptance export used a BR-003 trace and an undirected WF-001 integration association. The reviewer chose **Return for clarification**. The design reopened in a separate profile at v1 with **Clarification needed**, its review and its impact analysis intact. The original smoke-test steps below use a separate draft and a different workflow. Do not recreate those steps inside the accepted export.

## Final stabilization

**S1 and S2 passed.** The developer confirmed discovery, readability, connector markers, highlighting, expanded view and restoration of the design and review history. The documented digest verification was reproduced.

Use the developer's local **WpfAlbasBook.jframework-project-R4-MVP22.json** as a read-only input in a new browser profile. Record its initial SHA-256. Keep all downloads in a different folder.

1. **IMP-001 · Before entering Design Mode.** Open Visual System Explorer. Expect **Design Mode (1)**, **Current revision · R4**, the objective and **Clarification needed · v1**. Confirm that the proposed component is absent from the model index and that filtering, searching and inspecting remain read only. The count represents saved drafts in this project and feature. A new saved version increments the version of that draft. A separate saved design increments the count.
2. **IMP-001 · Historical context.** In an isolated synthetic workspace only, save one draft on R1. Create a test revision using the existing controlled editor and keep the feature ID. Explorer on R2 should show the earlier R1 draft with its original disposition. A new R2 design should show separately. Editing the latest version should not inherit the earlier disposition. Close the synthetic workspace separately.
3. **IMP-002 · At normal and expanded sizes.** Enter Design Mode on the developer export. Check the full LogToExternalApi name. Click the component, confirm its full stable ID in Properties, and compare the ID with its saved declaration. Use Expand and Return. Confirm that the relationship label remains legible between its endpoints. Select the integration association and check two circular markers, both highlighted nodes and the proposal style. Repeat at a second zoom level. For directed markers, use the synthetic fixture.
4. **Impact and boundaries.** Expect exactly two explicit references (BR-003 and WF-001), 16 declared relationships, zero computed paths and 17 potential impact declarations. Expect only TEST-001, TEST-003 and TEST-007 as candidates. All remain proposedNotExecuted. Check zero structural errors, three questions and two verification gaps. Confirm that design approval is disabled and the separate audit database request remains independent.
5. **IMP-003 · Review binding.** Expand v1 under Review. Inspect the existing clarification event. Compare the saved digests with the [independent verification procedure](VISUAL_DESIGN_DRAFT_CONTRACT.md#reviewed-content-digest--imp-003). Confirm that the 1,930-byte review input reproduces the recorded digest. Return to Explorer and check that the status and count persist. Recheck the file digest and leave the input unchanged.

The two stabilization scenarios passed in addition to the five original groups. Advanced routing and adaptive layout are deferred.

## Original acceptance procedure

## Group 1 · Explorer and design navigation

1. Open the original project in Project Workspace. Verify FEAT-001 Login at R4. Open Visual System Explorer. Try all six perspectives. Reset to the feature overview, enable Exact ID and search WF-002.
2. Select WF-002, zoom and pan. Choose Design Mode. Verify the header, project, revision, digest and Declaration list. Choose **Return to Explorer**. Confirm the search, filters, selection and viewport. Re-enter Design Mode.
3. Choose **New design**. Leave the existing dedicated login audit database request and its plan independent. Enter an objective to explore a separate integration for explicitly approved login events. Leave all excluded or undecided details visible.

**Expected:** Explorer has read-only controls. Only the design view offers proposals. Plans, revisions and accepted declarations are unchanged.

## Group 2 · Proposed integration component

1. Choose **Add Component**. Name it **LogToExternalApi**. Keep the generated ID or enter **CMP-LOG-OPT** before saving. Choose **Integration**.
2. Describe its purpose as forwarding only explicitly approved login-event information to an external logging or audit API. Under existing declarations, attach BR-003 and DI-002, then inspect source wording and scope. Check any reference seeded from Explorer.
3. In Open questions list the unresolved event scope, service address, credentials, authentication, contract, delivery behaviour and failure handling. Leave inputs, outputs and missing constraints unknown. Record the unresolved distinction between the dedicated database and external integration.
4. Toggle **Current model** and **With proposals**. Return to Explorer and back.

**Expected:** One amber dashed component, with a stable identity under the open feature, appears in the proposal view. Existing decisions about application logging have their original scope. The existing database request has no implied link. The proposal remains available across mode changes. Empty details remain visible as gaps.

## Group 3 · Relationships and inspection

1. Select the integration, then choose **Add Relationship**. Use **Pick from on canvas** to choose the proposal. Select **Pick to on canvas**, search for WF-002 and choose that existing node. Repeat once using the endpoint selectors.
2. Choose **Integration association** and describe a possible scope association for examination. No invocation, event transport or payload has been specified. Inspect the proposed link and its endpoint descriptions. Both ends should have circular markers.
3. Before saving, use a temporary second component to exercise a directional dependency, with a developer-supplied meaning. Check the square at From and triangle at To, then reverse the endpoints. Try a duplicate and two existing declarations. Remove the invalid temporary proposals. Attempt to remove a component with dependent proposals. Review the affected list and cancel. Keep only the original integration and association.
4. Select an existing declaration and inspect the source and neighbouring links. Confirm that there is no editor for adopted fields. Switch back to Explorer and check WF-001 and WF-002.

**Expected:** Only supported kinds appear for the selected pair. No automatic direction is inferred. Invalid pairs cannot be saved. Both login workflows retain their original definitions.

## Group 4 · Comparison, validation, impact and review

1. Use **Impact** to read the additions, explicit anchors, declared structure, computed paths, related rules and decisions, limitations, scenario statuses and coverage gaps. Inspect original scope text for BR-003 and DI-002. External audit transport and storage still need separate confirmation.
2. Review outstanding findings. Save draft with the open questions. Choose **Review**. Check base identity and version. Keep this real package incomplete. Approval must remain unavailable. Signing off or fabricating details for this project would invalidate the exercise.
3. For an independent positive check run the synthetic catalog test below. It provides explicit responsibilities, a rule, a relationship, inputs and outputs, constraints, a decision and a verification plan. It uses a separate workspace and a local test reviewer.

```powershell
npm.cmd test -- --watch=false --include=src/app/core/visual-system/design.spec.ts
```

**Expected:** In the synthetic test, the reviewer reviews and then approves the exact version. Editing requires a fresh draft and preserves earlier reviews. A changed base or substituted body cannot use the old review. No verification result or adoption is generated. The real project remains outside this positive path.

## Group 5 · Save, reopen and compare

1. Use **Save draft** after the last edit. Save Project in Project Workspace to another folder. Open the downloaded package in a fresh browser profile. Open the Explorer, enter Design Mode and select the draft. Check the ID, base digest, questions, traces, relationship meaning and review history. Save Project again under another name.
2. Compare each export with the original using a local JSON viewer. Compare the project, complete model object, planning, solution designs and implementation specifications. Check active revision 4 and the four original model digests. Decode the active revision and check both workflows and all seven verification statuses.
3. Match the 17 original artifacts by digest. For each, compare Base64 text, decoded bytes, byte count and SHA-256. A first design adds one portfolio artifact referenced by visualDesigns.sha256. Compare this reference and the portfolio bytes between the two exports. Check the baseline file digest again.
4. In a separate disposable copy, change the portfolio byte size. Try to open it. Confirm the error leaves the current project intact.

**Expected:** R4 is active, all seven statuses remain proposedNotExecuted and all original payloads match. There are 18 artifacts for this one-draft example. The additional record carries the proposed integration. Studio version, snapshot time and the separate proposal section are portable metadata. Keep all exports local.

Record pass or fail separately for the five groups. Capture the build version, project feature, revision, draft ID and version for any finding.
