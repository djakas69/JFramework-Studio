# Candidate Review Package format 0.1

After the developer accepts a response for further review, Studio makes two local UTF-8 JSON downloads available.

- `<feature>.candidate-model.json` contains the exact candidate JSON object extracted from the response, preserving the original candidate status and contents. Keep the response or complete review package for envelope-specific trace links such as `traceability.claimLinks`.
- `<feature>.candidate-review.v0.1.json` contains the complete reviewed context. It has `packageType: "jframework-candidate-review"` and `formatVersion: "0.1"`.

| Field | Content |
| --- | --- |
| `requestIdentity` | Original filename, byte size, original SHA-256 and verified MVP 09 request ID |
| `responseIdentity` | Original filename, byte size, original SHA-256 and the response’s matching declared request ID |
| `originalRequest` | Complete original request JSON, including all evidence selections, scope, mappings and content blocks |
| `originalResponse` | Complete original response envelope, including the candidate, trace records and unresolved issues |
| `validationSummary` | Findings, structural response validity, trace counts, and original source verification at the time of acceptance |
| `traceReviews` | One entry per response trace with zero-based `evidenceTraceabilityIndex`, manual `status` and `note` |
| `additionalEvidenceRequestReviews` | One entry per agent request with zero-based `additionalEvidenceRequestIndex`, manual `status` and `note` |
| `candidateAcceptance` | `accepted-for-further-review`, with model approval and implementation readiness flags set to false |
| `knownLimitations` | Studio workflow limitations plus original agent wording |

Studio inserts the original document object text in each envelope field so unrecognized data and internal formatting survive. The digests identify the separately imported original byte streams, including their encoding marker and outer whitespace when present. The nested JSON objects are contextual copies and their reserialized bytes may differ from the original files.

Manual review defaults to **Not reviewed** and evidence tracking defaults to **Open**. Changes to a review status, note or source verification result require fresh acceptance. The response, original evidence and active working model stay unchanged. Both downloads can contain sensitive source and internal details and remain under the developer’s control.

[AI response review design](AI_RESPONSE_REVIEW_DESIGN.md) · [Evidence traceability validation](EVIDENCE_TRACEABILITY_VALIDATION.md)
