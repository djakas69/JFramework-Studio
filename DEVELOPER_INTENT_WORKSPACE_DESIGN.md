# Developer Intent Workspace design

MVP 11 activates **Developer Intent** in Studio. The workspace records explicit target decisions with an independently validated MVP 10 Candidate Review Package as its immutable context.

| View | Responsibility |
| --- | --- |
| Input | Import a local version 0.1 Candidate Review Package or use the exact accepted session review. Display package and candidate identities, declared provenance and validation. |
| Overview | Show feature, candidate status, question and decision counts, original evidence request tracking, read-only scope and AI interpretations. |
| Open Questions | Preserve the agent’s original questions and provenance. Record answers, deferrals and related decisions. |
| Decisions | Create manual, question-linked or candidate-linked decisions. Search, filter and inspect linked context. |
| Constraints | Define categorized constraints through the same decision lifecycle. |
| Review and Export | Inspect approved and unapproved intent, unresolved questions and findings, then approve and download the prepared package. |

## Immutable review context

Studio reads strict UTF-8 JSON, calculates SHA-256 from the exact original review bytes, and retains the original package and embedded documents. Validation reuses the MVP 09 request checks and MVP 10 response, candidate, scope, and traceability checks. Studio checks exact request association, accepted-for-further-review state without model approval or readiness, required review structure, and a complete set of unique valid indices for trace and evidence-request tracking. It compares reported trace counts against independently resolved trace records.

The original request and response identities are imported declarations. The SHA-256 for the candidate refers to the exact candidate JSON slice extracted from the response. The original request and response byte digests cannot generally be recovered from nested JSON because surrounding whitespace and the original UTF-8 marker may differ. The worksheet displays those identities as declared.

The intent store keeps decisions, question states and exact prepared bytes in memory across application routes. Replacing or closing context requires confirmation when decisions, decision history or question reviews would be lost. An unsuccessful replacement retains the previous context. Successful replacement starts a fresh workspace and carries no intent into the new context.

## Model and evidence inspection

Candidate locations use JSON Pointers or unique identifiers recognized by the shared semantic index. The read-only model tree can supply a pointer for decision creation or linking. Choosing a model value can display candidate trace records, and selecting a cited range explicitly can attach it to the developer’s decision. No relationships are inferred from prose.

Explicit technical references use the original selection ID, baseline digest and inclusive report lines. They use the same locator and mapping resolver as Candidate Review. Only 80 embedded lines are rendered per page. When the original report matches its declared identity and every package block matches its original text, Studio offers revision-bound navigation to the Analysis Explorer range. The candidate and working model remain separate, and the workspace never writes to the model, analysis or candidate review stores.

Developer declarations may preserve or depart from previously observed behavior. AI questions, interpretations, candidate content and technical evidence are separately presented. Studio does not infer a fact from a developer decision or judge unrestricted natural-language meaning. Future reconciliation can consume the explicit intent records alongside other inputs to propose model changes.

[Developer decision lifecycle](DEVELOPER_DECISION_LIFECYCLE.md) · [Developer Intent Package format](DEVELOPER_INTENT_PACKAGE_FORMAT.md)
