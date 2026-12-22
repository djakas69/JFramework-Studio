# Developer Intent Package format 0.1

The local UTF-8 JSON download ends in `.developer-intent.v0.1.json`. Its package type is `jframework-developer-intent` and its format version is `0.1`.

| Field | Content |
| --- | --- |
| `packageId` | `DIP-` and a SHA-256 fingerprint of the ordered UTF-8 serialized manifest, including the review package byte digest |
| `feature` | Original feature identifier and name |
| `candidateReviewIdentity` | Filename, size, format version and SHA-256 of exact imported or accepted session review bytes |
| `requestIdentity`, `responseIdentity` | Original identities declared by the review package |
| `candidateIdentity` | Original candidate status and SHA-256 of its exact extracted JSON |
| `questions` | Stable local IDs, original wording and zero-based original response index, local state and note, and related decision IDs |
| `decisions` | Every current decision, revision, type, status, title, developer statement, rationale, feature association and explicit links |
| `constraintDecisionIds` | IDs of decisions typed Constraint. Their category and scope are available on those records |
| `decisionHistory` | Sequence, revision, event, prior status and resulting decision snapshot or deletion marker |
| `scopeChangeProposals` | Decisions with explicit scope operations, targets and current decision status |
| `unresolvedQuestionIds`, `unresolvedConflicts` | Open or deferred question IDs and concerns requiring manual reconciliation |
| `validationSummary`, `knownLimitations` | Findings and boundaries of the intent workflow |
| `candidateReview` | Complete original reviewed context, including request, response, evidence, candidate, prior review decisions and limitations |

The embedded review is included once. The request and response digests identify the separately imported original byte streams from MVP 10. Assigning a digest to the nested JSON object after serialization cannot independently verify those identities. The candidate digest identifies the extracted JSON object text. The local question indexes resolve against `candidateReview.originalResponse.openQuestions`; candidate pointers and evidence ranges resolve in the same immutable context.

Decision status carries approval. An export can include approved, draft, proposed, rejected and deferred records together, including unresolved questions. The export approval applies only to the exact prepared package bytes. Candidate status, model approval and readiness remain as recorded by the original context. This format supplies inputs for a future reconciliation workflow.

[Workspace design](DEVELOPER_INTENT_WORKSPACE_DESIGN.md) · [Developer decision lifecycle](DEVELOPER_DECISION_LIFECYCLE.md) · [Candidate Review Package format](CANDIDATE_REVIEW_PACKAGE_FORMAT.md) · [Model reconciliation design](MODEL_RECONCILIATION_DESIGN.md)
