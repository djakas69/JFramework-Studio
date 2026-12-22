# Model Reconciliation Review Package 0.1

After accepting a candidate, prepare the review preview and explicitly approve its exact content for local downloads.

- `<feature>.reconciled-candidate-model.json` contains the exact reconciled candidate JSON object slice. Retain the complete review package for envelope-specific traceability and provenance.
- `<feature>.model-reconciliation-review.v0.1.json` contains the complete reviewed context. Its type is `jframework-model-reconciliation-review` and its format version is `0.1`.

| Field | Content |
| --- | --- |
| `packageId` | `MRV-` followed by lowercase SHA-256 of the UTF-8 compact generated manifest before adding the ID and embedded documents |
| `requestId`, `requestIdentity`, `responseIdentity` | Associated request ID and original filenames, byte counts and calculated byte digests |
| `calculatedComparison` | Structural comparison records, counts, effective changed locations and independently detected array reorders |
| `validationFindings` | Blocking errors, warnings and developer-review findings |
| `decisionReviews` | Approved decision IDs and revisions, covered change indexes, developer assessments and notes |
| `traceabilityReview` | Zero-based response trace index to calculated change indexes, and indexes of untraced changes |
| `unresolvedIssues` | Original unresolved question IDs and evidence request tracking, plus separate developer notes |
| `functionalVerification` | Original and reconciled scenario locations, declared status, supported references and developer assessments with `executionEstablished: false` |
| `candidateAcceptance` | `accepted-for-further-development` with model approval, production readiness and implementation readiness flags set to false |
| `knownLimitations` | Studio review boundaries. Original and agent limitations remain in the embedded artifacts |
| `originalRequest`, `originalResponse` | Complete original JSON object text, including intent, evidence, candidate, agent results and traceability |

Indexes into `calculatedComparison.changedLocations` are zero-based. Original comparison pointers refer to the original candidate inside the embedded request. Reconciled pointers refer to the candidate inside the embedded response. The full values remain in those documents, so comparison records do not duplicate source content.

Original byte digests cover each entire imported file, including framing whitespace or a UTF-8 marker when present. The nested copies preserve the JSON object text and internal formatting. Their framing is part of the containing package. The generated envelope uses two-space indentation and a trailing line feed. Repreparing the same source snapshots, filenames and review decisions produces the same package ID and bytes.

A local export approval authorizes these downloads. It leaves the working model, original source, candidate status and original review artifacts unchanged.

[Review design](MODEL_RECONCILIATION_REVIEW_DESIGN.md)
