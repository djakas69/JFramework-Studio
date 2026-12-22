# Model Reconciliation Response format 0.1

The external reconciliation agent should return one JSON object. Studio publishes this contract inside the request. MVP 13 imports the response for an isolated structural comparison and developer review. Application to a working model is a separate future workflow. [Review design](MODEL_RECONCILIATION_REVIEW_DESIGN.md)

| Field | Value |
| --- | --- |
| `responseType` | String constant `jframework-model-reconciliation-response` |
| `formatVersion` | String constant `0.1` |
| `requestId` | Exact reconciliation request ID |
| `reconciledCandidateModel` | JFramework model object with `metadata.status` set to `candidate`, pending developer review |
| `decisionReconciliationResults` | One result per operative decision and approved revision |
| `modelChangeTraceability` | One record per proposed target change |
| `unresolvedQuestions` | Original unresolved questions with their original wording, status and notes |
| `unresolvedConflicts` | Conflicts or unsupported changes and the affected decision IDs or locations |
| `additionalEvidenceRequests` | Missing information and why it is needed |
| `knownLimitations` | Array of strings about the candidate, evidence and verification limitations |

A result contains `decisionId`, `revision`, `outcome`, `affectedModelLocations` and `reason`. Use one of `applied`, `partial`, `unresolved`, `unsupported` or `no-model-change` as the outcome. Use JSON Pointers relative to the reconciled candidate for affected locations. Explain incomplete outcomes and use an empty location array when no model location is affected.

A trace record contains `changeSummary`, `originalModelLocations`, `affectedModelLocations`, `governingDecisions`, `evidenceReferences` and `idChanges`. Original locations refer to the supplied candidate, and affected locations to the reconciled candidate. Each governing decision contains the supplied `decisionId` and approved `revision`. Each evidence reference contains the supplied `evidenceId`, original `baselineSha256`, and inclusive `startLine` and `endLine` within that selection. Use an empty evidence array for a target-only declaration that has no technical evidence link. Describe any necessary identifier change with `oldId`, `newId` and `rationale`.

An unresolved question record contains `questionId`, `originalText`, `status`, `note` and `reason`. A conflict record contains `description`, `decisionIds` and `modelLocations`. Each additional evidence request contains `missingInformation` and `reason`, and can include `originalRequestIndex`, `decisionIds` or `questionIds` when known. The original request index is zero-based in the input’s additional evidence requests. Preserve its existing tracking and avoid inventing coordinates for missing evidence. Use empty arrays for collections with no entries.

Keep historical facts unchanged and target proposals separate. Return unresolved and partial results when supplied context is insufficient. Model approval, implementation readiness and executed verification are outside the generated candidate.

[Request format](MODEL_RECONCILIATION_REQUEST_FORMAT.md) · [Workspace design](MODEL_RECONCILIATION_DESIGN.md)
