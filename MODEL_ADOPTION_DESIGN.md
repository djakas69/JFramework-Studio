# Controlled Model Adoption

MVP 14 adds **Model Adoption Workspace** under **AI Workspace**. It brings a reviewed reconciled candidate into the working model only through explicit developer authorization. The adopted JSON preserves its original candidate metadata and content.

| View | Responsibility |
| --- | --- |
| Input | Load a version 0.1 Model Reconciliation Review Package or use the exact approved review package from the current session. |
| Overview | Show independently determined eligibility, governing decision assessments, structural counts, source hashes and active model state. |
| Adoption Comparison | Preview initial creation or compare the current working revision with the candidate. Search by location or ID and inspect both values. |
| Outstanding Issues | Read original questions, notes, tracked evidence requests, conflicts, limitations and verification assessments. |
| Provenance | Inspect the artifact chain, approved revisions and the active working revision’s adoption record. |
| Review and Adopt | Prepare, inspect, acknowledge unresolved context, separately authorize replacement when applicable, authorize the exact adoption and commit. |
| Export | Prepare and approve the adopted working model and complete Model Adoption Package downloads. |

## Validation and identity

The importer validates strict UTF-8 JSON, calculates the review file’s actual SHA-256, recomputes its MVP 13 manifest identity and verifies the embedded request and response. For imported review files, embedded document text is checked against the declared original size and SHA-256 using the supported outer framing of optional UTF-8 BOM and no terminator, LF or CRLF. Embedded object bytes are never normalized. The approved session path validates nonstandard framing against the original immutable request and response blobs. Local reviews whose removed outer whitespace is outside the supported framing cannot establish original-byte identity through file import alone.

The importer reuses request, response, decision, source protection and candidate comparison validators. Comparison rows, trace coverage, question tracking, assessment references and verification records are recalculated and checked against the review manifest. The exact candidate SHA-256 is calculated from the reconciled response’s candidate object text. Only a review accepted for further development with every operative decision assessed Accepted is eligible. Review fingerprints and assessment strings establish internal consistency and recorded local decisions. They are unauthenticated and provide no semantic guarantee.

Outstanding issues and verification assessments travel with the candidate. The developer acknowledges them explicitly. A verification assessment never establishes that a scenario ran.

## Working model boundary

An empty Model Store receives R1. Replacement requires an eligible active working model and a separate replacement authorization. A declared feature identifier must match the imported scope. A legacy model without an explicit identifier must match both the declared feature name and baseline SHA-256. Ambiguous identities, absent fallback evidence and unrelated features block replacement. Adoption creates a complete replacement snapshot and never merges records.

The proposal captures the exact incoming review and candidate digests and the current model object, revision, epoch and import generation. Active model movement, a new import attempt, or an input change revokes prior authorization. The Model Store performs a synchronous guarded transaction. A successful commit advances its epoch, records the previous revision as parent and clears the redo branch. Reusing an authorization cannot append a duplicate revision. A failed operation leaves the current model and revision history intact.

An immutable record attached to the adopted revision retains the complete original review, independent validation findings, hashes, local authorization and revision lineage. Undo and redo select existing snapshots and their associated records together. Ordinary model consumers continue to read the active Model Store. Later ordinary edits create their own revision and retain the adopted ancestor through history.

Adoption establishes a working revision for further development. Model approval, implementation readiness, production readiness and execution of verification scenarios remain unestablished. Workspace state and revision history live in the current page session. Local export approval is associated with the exact active adoption and is invalidated when the working revision or workspace input changes.

[Adoption package format](MODEL_ADOPTION_PACKAGE_FORMAT.md) · [Reconciliation review design](MODEL_RECONCILIATION_REVIEW_DESIGN.md)
