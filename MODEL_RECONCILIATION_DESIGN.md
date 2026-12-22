# Model Reconciliation Workspace design

MVP 12 adds **Model Reconciliation Workspace** under **AI Workspace**. It prepares a provider-independent request for external reconciliation of a candidate with individually approved developer decisions.

| View | Responsibility |
| --- | --- |
| Input | Load a version 0.1 Developer Intent Package or the exact approved intent bytes from the current session. Display the input and candidate identities. |
| Overview | Show calculated approval, scope, history and trace counts, validation findings and declared original artifact identities. |
| Approved Intent | Read approved decision revisions and inspect their question, candidate and evidence links. Other decisions are marked non-operative. |
| Reconciliation Scope | Display the original Feature Scope separately from the explicit scope proposals governed by approved decisions. |
| Unresolved Issues | Preserve original question statuses and notes, existing evidence requests and tracking, explicit unresolved links, AI uncertainties, limitations and conflicts. |
| Request Preview | Prepare one deterministic request, inspect its exact size, generated instructions and expected response, and optionally copy instructions alone. |
| Review and Export | Approve the exact prepared request for full JSON copy or local download. |

## Independent validation

The importer reads strict UTF-8 JSON with duplicate-key rejection and hashes the entire original intent file. It recomputes the MVP 11 manifest identity and reuses the Candidate Review importer for request association, original evidence validation, candidate inspection, trace resolution and review tracking. It checks the candidate digest against the exact embedded model JSON, and checks that declared request and response identities match those in the embedded review. Original review, request and response digests remain declared when only embedded objects are available.

An approved session input comes through Developer Intent’s existing export gate. The file format records individual decision approvals and consistency history. It carries no separate signed package approval, so an imported file is validated as an MVP 11 export artifact.

The importer checks decision IDs and scope associations, resolves model pointers or unique element identifiers, validates evidence IDs and ranges against their selections and mappings, and recomputes question links, open question IDs, constraint IDs and scope proposals. It independently computes blocking and manual findings. The imported summary is checked as a record and cannot substitute for validation.

History replay checks sequence, sequential local decision creation, revisions, prior status, allowed transitions, deletion rules and exact equality between current decisions and their latest live snapshots. An approval must preserve the preceding draft or proposed content and pass the existing approval checks. Corrected draft values may remain in history since they were never operative. The replay verifies internal consistency. History and artifact fingerprints do not authenticate a person or establish technical correctness.

## Request boundary

Only approved decision revisions and their explicit proposals authorize changes. An approved link to an open or deferred question or an unapproved related decision remains explicitly unresolved. No natural-language inference changes scope or approval. A structurally valid package with zero approved decisions can still be exported. Its request authorizes no model changes.

The original intent package is embedded once. Pointers distinguish operative and non-operative decisions and identify the original candidate, scope, evidence and unresolved collections. Evidence inspection pages up to 80 original lines at a time without requiring the Analysis report. Model and evidence checks resolve the imported context independently of the active Model Store.

Changing instructions, closing input or beginning any replacement clears prepared bytes and approval immediately. A failed replacement leaves no previously derived request active. Preparation is local and works after the browser is offline once the application workspace has loaded. Only approved downloads or full clipboard copies use the prepared JSON. No backend, provider execution, response import, automated reconciliation, model approval or application to a working revision is part of this workspace.

[Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md) · [Response contract](MODEL_RECONCILIATION_RESPONSE_FORMAT.md)
