# Developer decision lifecycle

A decision receives a workspace-local identifier such as `DI-001`, starts at revision 1 in Draft, and retains its identifier across revisions. Deleted identifiers stay reserved for that workspace. A decision is associated with the imported feature and can explicitly link original questions, candidate locations, evidence selections and other decisions.

| Type | Developer declaration |
| --- | --- |
| Preserve | Keep a behavior or requirement in the target |
| Change | Change existing functionality or behavior |
| Exclude | Remove functionality from the target scope |
| Add | Introduce a new target requirement |
| Constraint | Define an explicit restriction for a specified scope |
| Clarification | Resolve a question or make a declaration more precise |

A constraint is a decision with a category and scope. Supported categories are Functional, Architecture, Data, Security, External contracts, User interface, Performance, Operational, Verification and Other. Drafts may be incomplete while under development. Approval requires the title, statement, rationale, category and scope where applicable, and structurally valid explicit links. New target requirements can be approved without source evidence.

Draft, Proposed, Rejected and Deferred are explicit editable states. A Draft or Proposed decision can be explicitly approved. Approved decisions in the UI are read-only until the developer withdraws approval, which returns them to Proposed. An edit applied to an approved record through the domain also returns it to Proposed and records the transition. Approval must be withdrawn before deletion. Decisions linked from other records must be unlinked before deletion. History records prior status, revision, event and the resulting snapshot where present. It is local session history without authentication or tamper resistance.

## Scope and conflicts

The original Feature Scope stays read-only. Add, Change, Exclude and Constraint decisions can declare an explicit scope target. These respectively propose new functionality, changes, removal and restrictions. When two active decisions declare Add and Exclude on the same normalized target, Studio shows a manual concern and prevents both from being approved. Repeating an entry already in the corresponding original scope list raises a warning. A Preserve decision and a Change or Exclude decision linked to the same question or model location also raise a manual concern. Studio leaves those statements and concerns available for later reconciliation.

## Question review

`Q-001` and subsequent local IDs are derived from the response order. The original response identity and zero-based index identify the provenance. Open questions start without answers. **Answered** requires a resolution note or a linked active decision with a statement. **Deferred** and **Not applicable** require written reasoning. Question state and decision approval are independent. If later changes remove the only answer to an Answered question, the validation finding prompts review before export.

Approving a package authorizes export of the exact snapshot with all current decision states, unresolved questions and history. It does not change any decision status. New edits, transitions, question changes or successful input replacement invalidate export approval.

[Workspace design](DEVELOPER_INTENT_WORKSPACE_DESIGN.md) · [Developer Intent Package format](DEVELOPER_INTENT_PACKAGE_FORMAT.md)
