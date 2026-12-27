# MVP 25 manual acceptance · developer workflow passed

The developer passed A–D, wrong-request rejection, IMP-002 with the default untouched and explicit R1 → R2 adoption. Codex checked historical decision preservation in Chrome and verified persistence, negative controls and artifact integrity. See the [verification record](IMPLEMENTATION_REPORT.md#final-acceptance-and-verification-sources).

Work on copies. The local tmp fixtures are excluded from Git. Open a project in Project Workspace, then Visual System Explorer → Design Mode → Design Handoff → Implementation Review → Implementation Feedback.

1. **Real R4.** Open the MVP 23 R4 project. Inspect the external logging clarification. Confirm there is no request preparation or adoption. Check the logging restrictions, separate audit database request, R1–R4 and seven unexecuted scenarios.
2. **Failed attempt.** Open tmp/mvp24-stable-fixture/imp001-saved.json. Select the failed pagination report. Inspect blockers and confirm R1 stays active.
3. **Accepted attempt.** Select the successful report under authorized v1. Inspect both original hashes. Choose synthetic, prepare, inspect and download. Confirm R1 remains active.
4. **Simulated analysis.** Copy tmp/mvp25-final-fixture/post.json to a new file. Replace only the request digest with the SHA-256 of your newly downloaded bytes. Import post.txt from that folder and your JSON. Compare the cited line with the proposed finding and inspect RULE-020 and DEC-020. Record the review with identity, rationale and acknowledgements. Separately authorize adoption. Verify one child R2, unchanged R1, unchanged verification statuses and linked provenance.
5. **Blockers.** Repeat on fresh copies. Mark the assessment as contradiction or unexpected, remove the evidence or use a different digest. Confirm rejection or visible blockers and no new revision. Open the MVP 24 synthetic package with unsigned v2. Earlier v1 acceptance must be historical.
6. **Portable history.** Save and reopen the synthetic and real copies. Inspect adoption history and original evidence on the synthetic copy. Compare previous revisions and artifact payloads with the originals. The real copy must still show R4 and clarification only. The local saved examples are in tmp/mvp25-final-fixture and tmp/mvp25-real-fixture under reopened.json.

## IMP-002

1. Open a copy of MVP/25/test B/imp001-saved.json. Select the accepted successful report in Implementation Review and open Implementation Feedback.
2. Prepare and download a synthetic request. Use MVP/25/test D/post.txt and a copy of the matching analysis JSON. Bind the copy to the new request by replacing requestSha256 with the lowercase SHA-256 of the downloaded bytes. Import TXT then JSON. Confirm OBS-020 and one structural difference.
3. Enter reviewer and rationale. Check the observation. **Leave Outcome untouched.** Confirm the review button stays disabled until compatibility is acknowledged. Check compatibility and record the review.
4. Check for Accept observation in history and readiness for controlled adoption. Save and reopen. Confirm R1 is still active and adoption remains a separate action.
5. On fresh copies explicitly choose each of Accept observation, Request changes and Reject candidate. Confirm the saved decision matches each selection. Only acceptance should expose adoption. Repeat with a contradiction and check that acceptance is disabled.
6. Reopen the previous RequestChanges project. Confirm the historical decision remains Request changes. Use a fresh analysis for a corrected review.


After reopening R2, try adoption again. Confirm the action is unavailable and only one child exists. Inspect R1 in revision history. Compare rules, decisions and verification statuses with R2. Check request, source, analysis and review links against the stored digests.
