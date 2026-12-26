# MVP 24 · Implementation Review developer acceptance

**Developer acceptance complete · v0.24.0.** All three stabilization scenarios passed. IMP-001 is closed.

| Scenario | Result | Confirmed behaviour |
|---|---|---|
| S1 | Passed | The failed submission could be reviewed but acceptance was blocked. |
| S2 | Passed | The successful submission was eligible and the developer recorded acceptance. |
| S3 | Passed | Historical records were preserved and distinguishable from current acceptance. |

## Repeating the checks

Use disposable profiles and copies. Run npm start from the repository root. Start in Projects. All paths below are local to the checkout. Do not send project packages to a reporting agent.

## IMP-001 · Acceptance controls

Keep the originals unchanged and save to different filenames. Both controls contain simulated claims only.

1. **S1 · Failed control.** Open the original local Synthetic-Pagination-MVP23.json in the MVP 23 response-template folder. Use the saved authorized implementation handoff for specification v1. In Implementation Review import Synthetic-Pagination-MVP24-failed-result.json from the local MVP 24 results folder. Confirm IR-cc47c931-8812-4995-8ad4-a3f79cf6b1e0, failed, two unimplemented requirements, two unrun scenarios, no file, test or evidence records and 11 potential gaps. Inspect the blockers near Developer review. Review accepted must be disabled for both items and the overall decision, including after entering identity and rationale. Try clarification, changes requested and rejection. History may grow only for the chosen valid actions.
2. **S2 · Positive control.** Under the same current authorization import Synthetic-Pagination-MVP24-successful-result.json. Confirm IR-0eba4dfa-170b-467b-8a2c-b22034647506 opens unreviewed with two implemented requirements, one file, one test, two reported passes, two references and zero scope or evidence gaps. Accept one requirement and check that overall acceptance remains locked. Accept the second and add an outstanding finding. Confirm the lock remains. Clear the resolved finding, select overall acceptance and record a scoped rationale and developer identity. Save a copy and reopen. Check both histories and all original scenario states.
3. **Boundary checks.** On isolated copies use a new result ID for each attempt. Remove a coverage row or a direct evidence link, omit file or test traceability, mark a scenario blocked, remove scenario evidence or map a change to an unknown component. Verify the affected item and overall acceptance are locked. Unused evidence and unmapped optional test notes appear as advisories. Verify an extra unused reference alone leaves a complete submission eligible. Check that a later attempt starts with empty review history.
4. **S3 · Historical control.** Open a copy of Synthetic-Pagination-MVP24.json. Inspect both original accepted events, their timestamps, decisions and exact digests. Both are historical under unsigned specification v2. Select the failed one and inspect the preserved record warning and blockers. Neither may show current acceptance. Save a separate package, reopen and compare the entire implementationResults manifest, original artifacts, model history, verification statuses, authorized v1 and unsigned v2 with the input.

**Decision rules.** Current authorization, the newest attempt, successful outcome and declared scope are common prerequisites. Each required item needs full coverage, direct evidence, linked files and tests with evidence and linked scenarios reported passed with evidence and test traceability. Tests can map through a required scenario. Unmapped or out-of-scope changes and declared deviations prevent acceptance. All required scenarios must satisfy the checks even where they lack a requirement link. Item findings are open issues. All item assessments must be accepted and outstanding developer findings must be resolved. Retain the resolution in the rationale. Prior history remains available. Questions, pending decisions, additional unmapped tests and unused evidence prompt inspection. Treat material unresolved matters as outstanding findings. Studio evaluates declarations and never independently verifies the referenced evidence.

## Synthetic setup

The isolated pagination project in `tmp/mvp24-fixture/roundtrip.json` has the previously approved design v1 and its own reviewed and explicitly authorized specification v1. The developer's final MVP 23 project is a separate historical case. Each request is unique. Use one fixture at a time.

Local files next to roundtrip.json are good.json (complete), partial.json (missing coverage), deviation.json (outside component), bad.json (incorrect request digest), again.json (new attempt), failed.json (reported failure), and historical.json (bound only to the original superseded request). The files contain synthetic claims. No reported change or scenario was executed.

To rebuild the isolated case, open the approved pagination copy, go through Visual System Explorer → Design Mode → Design Handoff → Implementation Specification. Prepare a draft and inspect the local pagination boundary. Record a separate developer review, then explicitly authorize that precise scope in the disposable fixture. Prepare an authorized implementation JSON, inspect it, export it and save the project. Download a new response template in Implementation Review. For a newly generated request use this binding in each synthetic report and fresh unique IDs. The [example](implementation-result.example.json) contains placeholders and intentionally cannot match a live project.

## 1 · Navigation and integrity

1. Open roundtrip.json. Choose Visual System Explorer, Design Mode, the saved pagination component and Design Handoff. Open Implementation Review. Repeat from the exact saved implementation preview.
2. Check request ID, revision, design version, signed specification and authority. Download the template and compare every binding field with the [contract](IMPLEMENTATION_RESULT_FORMAT.md). Compare Get-FileHash -Algorithm SHA256 on the original downloaded handoff with the request digest.
3. Import bad.json, then a copy with a changed revision, duplicated result key or extra raw payload. The attempt list, dirty state and previous selection must be unchanged. No raw rejected text should appear.
4. Import good.json. Compare its SHA-256 and length against the file, check the successful agent claim and confirm Unreviewed. Reimport it. A duplicate must leave the count at one. Use Save Project to retain the attempt.

## 2 · Requirement and scope comparison

1. Inspect both authorized requirements, their associated file, component, evidence label, test and approved boundary. Check the original design, applicable rule and developer decision, constraints, explicit exclusions and proposed acceptance criteria.
2. Inspect the two scenarios. Compare expected behaviour and reported observations. Both source statuses must still be proposedNotExecuted even when the report says passed. No evidence link should trigger an external request.
3. On a separate copy import partial.json, deviation.json and failed.json. Find the missing requirement, scenario and evidence gaps, out-of-scope component, unmapped file, declared deviation and pending decision. Inspect the failure summary without recording a successful execution. Return to the single-attempt copy for group 3.

## 3 · Developer review and resubmission

1. Choose good.json. Record a developer name, rationale, a finding on an individual requirement and outstanding findings. Request clarification, then request changes. Check both timestamps and their exact report, handoff and edition digests. Check that blank identity or rationale blocks recording.
2. In this synthetic scope only, choose Review accepted overall before resolving the individual assessments. Expect refusal. Set all the item decisions to Review accepted, explain the exact scope and record it. Inspect the earlier decisions. The agent status and model scenario statuses must retain their values.
3. Import again.json. Its review starts empty. Open the earlier attempt and inspect its old acceptance. Current acceptance must be locked for that attempt. On the newest attempt record a rejection and verify that the older entry retains its own history.

## 4 · Historical authority

1. Open the local real R4 MVP23 project. Navigate to the external logging proposal and its clarification request. Check that implementation-result upload and acceptance are unavailable. Check the independent audit database request in Business Requests. Save a separate copy and compare planning, R4 and all existing artifacts.
2. Open the developer's Synthetic-Pagination-MVP23-final.json. Inspect the reviewed v1 and its authorization, then unsigned v2. Select the historical implementation request and try good.json. Expect a binding rejection. Import historical.json. Inspect v1, the stale warning and disabled current acceptance. Confirm no authorization appears on v2.
3. On separate disposable copies of the active synthetic project, import a report then change the active revision, save a new design version or regenerate the linked specification. In each case reopen the original request. The old report stays visible. Current acceptance must be unavailable.

## 5 · Portable history and rejection

1. Save a new project from group 3. Reopen in an isolated profile. Compare review order, actor, rationale, requirement assessments, outstanding findings and history with the previous profile. Check the attempt picker and dirty flag after another valid import.
2. Compare the original model and all pre-existing artifacts by digest, byte size and Base64, including specifications, authorization, planning, solution records and handoffs. Compare [history and artifact digests](PROJECT_PACKAGE_FORMAT.md) and original bytes. Only the implementation extension, new result artifacts and snapshot metadata should differ.
3. Edit a disposable copy to corrupt one result artifact, a request digest or a review record. Try to open it over an active project. Expect a validation error and the previous workspace intact. Reopen an older package without the extension. Expect no fabricated reviews, grants or execution events.
