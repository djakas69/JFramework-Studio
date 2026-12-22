# Model Adoption Package 0.1

After adoption is committed to the active working revision, prepare and separately approve both exact download bytes.

- `<feature>.adopted-working-model.json` contains the exact adopted candidate JSON. Keep the complete package for envelope-specific trace links and review details.
- `<feature>.model-adoption.v0.1.json` contains a `jframework-model-adoption-package` with format version `0.1`.

| Field | Content |
| --- | --- |
| `adoptionId` | `MAD-` followed by SHA-256 of the UTF-8 compact JSON array of format version, exact review SHA-256, exact candidate SHA-256, previous model SHA-256 or null, base working epoch and resulting revision ID |
| `adoptedAt` | Timestamp recorded by the successful local transaction |
| `feature` | Original feature identifier, name and baseline SHA-256 |
| `reviewPackageIdentity` | Original review package ID, filename, byte count and calculated SHA-256 |
| `candidateIdentity` | Calculated SHA-256, exact UTF-8 size and original declared candidate status |
| `authorization` | Explicit outstanding issue acknowledgment and adoption approval, and whether replacement was separately authorized |
| `previousWorkingRevision`, `resultingWorkingRevision` | Working revision identifiers, filenames, byte counts and hashes. The previous revision is null for initial adoption. |
| `independentValidationFindings` | Findings from the independent reconciliation review checks |
| `outstandingIssues`, `functionalVerification` | Original tracked questions and evidence requests, review notes and scenario assessments. Full wording and agent follow-ups remain in the embedded review chain. |
| `lifecycle`, `knownLimitations` | Working adoption state, explicit approval, readiness and execution limitations |
| `originalReviewPackage` | Complete validated original review object, with request, response, governing decisions, evidence, candidate and developer assessments |

The package embeds the reviewed object text once. Its declared review checksum covers the original imported file, including its framing, which remains in the immutable in-memory record. The original model download includes the exact extracted candidate slice. Generated package fields use two-space JSON indentation and a trailing LF. Repeated preparation from the same recorded revision yields the same identifier and bytes. A new adoption is a separate transaction with its own recorded lineage and timestamp.

Approval of the export authorizes a local download. It leaves the original artifacts, working revision and recorded lifecycle outcomes intact.

[Adoption design](MODEL_ADOPTION_DESIGN.md)
