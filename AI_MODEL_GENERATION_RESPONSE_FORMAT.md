# AI Model Generation Response format 0.1

An external agent should return one JSON object. Preserve the request ID verbatim so a future review workflow can associate the candidate and supporting diagnostics with the request.

| Field | Type and meaning |
| --- | --- |
| `responseType` | String constant `jframework-model-generation-response` |
| `formatVersion` | String constant `0.1` |
| `requestId` | String copied exactly from the original generation request |
| `candidateModel` | Distinct JSON object following the versioned Model Generation Profile |
| `evidenceTraceability` | Array of trace records described below |
| `interpretationsAndUncertainties` | Array of strings preserving interpretations, contradictions and uncertainties |
| `openQuestions` | Array of strings describing unresolved questions and pending developer decisions |
| `additionalEvidenceRequests` | Array of objects with string fields `missingInformation` and `reason` |
| `knownLimitations` | Array of strings explaining limitations of the candidate and available evidence |

Return empty arrays for lists with no entries. Each source-specific factual claim must have at least one trace record. Multiple claims may reference the same selection, and multiple selections may support one claim.

| Trace field | Value |
| --- | --- |
| `modelLocation` | JSON Pointer relative to the candidate model object or its stable element identifier |
| `evidenceId` | Exact supplied selection ID |
| `baselineSha256` | Original report SHA-256 from the declared baseline and matching locator |
| `startLine`, `endLine` | Original one-based inclusive coordinates within the cited selection |

Use original coordinates instead of block-relative coordinates. Distinguish evidence-backed claims from developer declarations, inferred behavior and proposed target design. Describe the missing information and why it matters in each additional evidence request. Leave unsupplied evidence IDs and coordinates out of those requests.

The response holds a proposal for human review. MVP 10 validates the response alongside its original request and lets the developer accept it as an isolated review candidate. Model approval, provider execution and application to the active working model remain separate workflows. [AI response review design](AI_RESPONSE_REVIEW_DESIGN.md)

[Model Generation Profile](MODEL_GENERATION_PROFILE.md) · [Request format](MODEL_GENERATION_REQUEST_FORMAT.md)
