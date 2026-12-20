# Evidence traceability validation

Studio validates each entry in the response envelope’s `evidenceTraceability` array independently. Its position identifies the trace throughout review and export. Multiple traces can cite the same model value or evidence selection.

| Check | Rule |
| --- | --- |
| Model location | A JSON Pointer is relative to the candidate root. The empty pointer selects the root, `~1` escapes a slash, and `~0` escapes a tilde. Array indices are nonnegative decimal integers with no leading zero except `0`. |
| Element identifier | Studio resolves exact matches from its model identity index. An unqualified identifier must identify one distinct object occurrence. If the same identifier occurs across sections, categories or historical contexts, use a pointer to disambiguate. |
| Evidence selection | The package-local ID identifies a supplied selection in the matched request. |
| Baseline and range | The lowercase digest must match the request baseline. Original coordinates are safe, inclusive, one-based integers within the selection. |
| Content mapping | The selection’s mapping must locate the corresponding original lines in an available content block. |
| Candidate claim links | When supplied, `candidateModel.traceability.claimLinks` must be an array. A zero-based `evidenceTraceabilityIndex` must refer to an existing trace. The link’s model location must resolve to the same candidate value as that trace. |

Invalid locators and inconsistent claim links are blocking integrity findings. Traces with valid field types and locations await the original request when a matching request is unavailable. The UI displays trace counts, not counts of unique factual claims. Candidate reference diagnostics use Studio’s ordinary current and historical reference scopes.

The evidence viewer resolves the actual embedded block through the validated selection mapping and renders at most 80 lines at once. Its displayed line numbers are original report coordinates. This works independently of the Analysis Store. If the original report is open, Studio checks its exact checksum, size and line count, then compares each embedded block with the corresponding decoded report text. A verified link opens the original range in Analysis Explorer using the current artifact revision. An absent, unrelated or contradictory report leaves independent source verification unavailable.

A valid locator establishes the candidate location and the cited text. The developer still evaluates whether the text supports a claim and whether relevant claims have been omitted. **Supported** records that assessment explicitly. Studio does not calculate semantic confidence or functional readiness.

[AI response review design](AI_RESPONSE_REVIEW_DESIGN.md) · [AI model generation response format](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)
