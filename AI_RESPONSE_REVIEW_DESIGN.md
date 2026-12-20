# AI response review design

MVP 10 adds **Model Candidate Review** beside **Model Generation Request** in AI Workspace. The review workspace reads the two version 0.1 JSON artifacts, validates their association, and isolates the generated model for developer review.

| Tab | Responsibility |
| --- | --- |
| Input | Import an original request or use the exact approved session request. Independently import the agent response. Show filenames, artifact digests and association. |
| Overview | Show calculated contract findings, candidate and trace metrics, report verification and manual review counts. |
| Candidate Model | Inspect original candidate JSON, section counts, Model Explorer search and tree, and scoped reference diagnostics. Open associated envelope traces from the tree. |
| Evidence Traceability | Filter traces, inspect their candidate values and original evidence, optionally navigate to the verified report, and record a manual assessment. |
| Open Questions | Inspect the agent’s interpretations and uncertainties, questions, and limitations in separate collections. |
| Evidence Requests | Review missing information and reasons. Record follow-up status and notes, or navigate to existing analysis and evidence-packaging tools. |
| Review and Export | Inspect findings and accept the response for further review. Download the standalone model or the complete review package locally. |

## Immutable inputs and validation

Studio decodes strict UTF-8 JSON, calculates SHA-256 on original bytes, retains the original inputs and freezes their parsed documents. Duplicate JSON object properties are rejected throughout each artifact. Unknown response fields and unsupported candidate sections are preserved and surfaced for review. The workflow checks the required generation profile sections and requires candidate status. Optional sections can be omitted. Stored approval or readiness claims in the recognized candidate metadata and readiness fields block acceptance.

Request validation checks the supported task, configuration, profile, response contract and principles, and reuses the evidence package’s independent validation of scope, baseline, ranges, blocks and mappings. It recomputes the MVP 09 request ID from the source-package digest declaration, versions and configuration. The response ID must match it exactly. That identity and the SHA-256 of each original file serve different purposes. The IDs and digests do not establish authorship and the original evidence package byte digest remains a request declaration when only the nested package is present.

Developer-declared scope values are compared exactly as strings or ordered lists using the evidence package field names. Supplied metadata aliases for feature identity, name and technology must agree as well. A missing or changed declaration blocks acceptance and appears in findings. Additional scope keys are preserved with a manual review finding. Studio does not infer that differently worded declarations or lists mean the same thing.

## Isolation and review lifecycle

The candidate uses its own source slice, parser tree, semantic index and reference diagnostics. Candidate Tree uses Model Explorer’s read-only tree and routes to trace records in this workspace. The active Model Store and its revisions are independent from candidate review. All data is rendered as text and no provider or network integration is involved.

Trace states are **Not reviewed**, **Supported**, **Questionable**, and **Not supported**. Supported requires an explicit developer choice. Evidence request states are **Open**, **Deferred**, **Rejected**, and **Resolved**. These record follow-up choices. They do not select evidence or create source facts. Both sets of decisions can include notes and live outside the immutable AI output. Replacing or closing either input clears both sets and revokes approval immediately. Any changed review status or note also revokes approval.

Acceptance requires a matched pair, a structurally valid candidate, consistent developer scope and intact traceability. If the matching original report contradicts the supplied text, source verification blocks acceptance. Any change in source verification status revokes export approval so the review summary reflects the status at acceptance. Warnings, pending questions, and evidence requests may coexist with acceptance for further review. Approved downloads bind to the exact input snapshots and review state in the session.

Future workflows can turn reviewed questions into explicit developer decisions and create a new evidence request. This version does not incorporate the candidate into an active model or rerun generation.

[Evidence traceability validation](EVIDENCE_TRACEABILITY_VALIDATION.md) · [Candidate Review Package format](CANDIDATE_REVIEW_PACKAGE_FORMAT.md)
