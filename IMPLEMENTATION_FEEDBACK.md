# Implementation Feedback · Studio 0.25.0

## Authority

Implementation Review owns the report and its decisions. Only the current, successful, eligible, explicitly accepted result of an authorized implementation handoff can start feedback. Studio checks the exact request, report, accepted review, approved design, signed specification, project and active base revision at each step. A later decision, superseding attempt, newer specification or changed baseline can leave a readable record without current authority. Preparing a newer analysis supersedes the earlier operation for that attempt.

## Local exchange

Prepare a request and inspect the generated JSON before download. The version 0.1 post-implementation request contains the binding, scoped requirements, decisions, exclusions, approved design, verification context, reported claims and response template. Hash the downloaded bytes directly with SHA-256, including any final newline. The request authorizes read-only comparison only. Studio does not contact a provider or run the submitted code.

Use an independently prepared, sanitized local Roslyn-style text summary. Select synthetic for simulation and include [SIMULATED] in the heading. Use observed only for actual evidence inspected locally. With unavailable source, return an empty source digest, empty observations and explicit limitations. This cannot support adoption. Review every input before import. Remove private data, raw code, credentials and unrelated records. Pattern checks cannot identify every sensitive value. The project retains the supplied bytes.

Copy the exported response template and use its exact field names and format version. Bind the request and TXT using lowercase SHA-256 of their original bytes. For example, run Get-FileHash -Algorithm SHA256 -LiteralPath .\post.txt and lowercase the hex output. Use a unique OBS- identifier, the exact reported change, approved component, relative file and governing IDs. Cite a one-based line within a type. The trimmed line must equal a member heading (Property, Method, Field, Event or Constructor), colon and space, relative path, space, vertical bar, space and the entire observation. For example:

    Property: ui/Previous.ts | The Previous control derives its enabled state locally from currentPage greater than one.

Use confirmed, unconfirmed, missing, unexpected or contradiction. Record gaps in the limitations list. An agent's classification is a claim. A line match establishes traceability only. The developer must compare meaning with the governing rules and reject conflicting descriptions even if labeled confirmed.

## Reconciliation and storage

Only scoped technical findings can change. Add a new observation, or modify or remove a finding with matching feedback provenance. Existing rules, decisions, requirements and verification scenarios are protected. Unmapped changes, unsupported claims and unresolved conflicts block adoption. Correct the inputs and prepare a fresh request. Studio reuses analysis line references, semantic inspection, structural comparison, protected context checks and guarded revision publication. This narrow comparison does not require fabricating a Developer Intent package.

Review and adoption are separate decisions. The optional implementationFeedback section links the original attempt and review ordinal to request, response and source artifacts in the existing SHA-256 table. Review and adoption link the candidate and child revision to their parent. Restore validates the chain and reconstructs the candidate before replacing the workspace. Older packages can omit this section. Checksums detect inconsistent bytes and links. They do not authenticate the analyst or certify that a report represents a particular checkout.

Real use requires a current authorization, developer-accepted result, access to the matching implemented source and a trustworthy sanitized local analysis. Studio neither parses an entire repository nor executes functional verification. Keep simulated revisions in isolated projects.
