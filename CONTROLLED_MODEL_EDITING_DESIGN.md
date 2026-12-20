# Controlled Model Editing design

## Transaction lifecycle

Model Explorer, Reference Explorer and Change Impact Analysis can open the editor with a selected occurrence. Links carry the active import epoch and source offset. Each transaction has a session-local ID, exact base epoch, selected occurrence, requested operation, reason, original and proposed values, and any prepared reference updates.

1. **Prepare** checks the draft and builds a temporary source-backed candidate.
2. **Analyze Impact** runs the existing impact engine against the active Model Store snapshot.
3. **Preview Changes** exposes the candidate's per-location JSON diff, including each reference update, removed declarations and logical change count.
4. **Validate Candidate** parses the actual candidate, builds temporary semantic and reference indexes, and compares them with the current indexes.
5. **Approve** records explicit developer approval for that exact validated candidate.
6. **Commit** publishes the complete candidate and history entry in one Model Store signal update.

Draft edits discard the transaction and its analysis, validation and approval. Validation clears previous approval. Import, close, commit, undo and redo advance the active epoch and invalidate stale transactions. An in-progress import blocks commits. The preparation state is scoped to the editor view.

## Editing policy

The editor accepts current `id` occurrences outside protected locations. It modifies existing direct JSON scalar properties. Input uses JSON syntax, with quotes for strings. A scalar type change requires its own explicit option, and containers are outside this operation. Identity fields use the rename workflow. The generic editor protects status and approval fields, declared `modelVersion`, and provenance, evidence and lineage locations. Historical occurrences, mixed current and historical identity objects, and descendants of `legacyModel` are protected.

Rename changes exactly one identity token. The optional update operation uses the existing index's incoming query for that exact occurrence. It prepares a token replacement for each uniquely resolved declaration and blocks preparation if any required edit reaches a protected location. Ambiguous references, evidence and incidental text are excluded. The candidate must still resolve every prepared update uniquely to the same occurrence.

Removal deletes the selected declaration and its subtree. Only recognized element collections are eligible, and protected content inside the subtree blocks removal. Declarations inside the removed range leave with it. Surviving references are validated independently. Studio does not cascade-delete related elements.

## Candidate generation and validation

The existing syntax tree supplies exact source offsets, with a separate offset for a leading UTF-8 BOM. Studio replaces only declared token ranges. Removal deletes the declaration and one adjacent comma where needed, preserving intervening whitespace. Source slices outside these ranges are copied unchanged, including duplicate member names, unknown content, line endings and numeric spellings. Preview shows before and after JSON plus the path and base character offset for each logical change.

Candidate validation checks JSON syntax and verifies the actual text against the prepared patch output to protect untouched and historical content. It rebuilds indexes from those bytes. Surviving occurrences are paired by offsets translated through the prepared edits, so a change in text length or array position does not change identity correspondence. It checks scoped identifier conflicts, newly unresolved or ambiguous references, lost reference scope, unintended target changes and incomplete reference updates. A surviving reference that would gain a different unique target blocks removal. Existing unrelated diagnostics remain warnings. The impact analysis supplies manual review context. Validation covers these implemented rules.

## Working revisions, undo and redo

The Central Model Store retains the original snapshot, active snapshot and an in-memory revision history. Studio revision IDs and parent IDs are independent of declared `modelVersion`. Committed entries record the operation, timestamp, reason, modified source locations and validation summary. Failed or stale commits leave the working state unchanged.

Undo follows the parent revision. Redo restores the previously undone snapshot. A commit after undo clears the redo path and retains earlier revisions in the history. Switching the active snapshot advances the epoch, so all existing store consumers rebuild as needed. Navigation to **History** shows the recorded transactions and current revision.

## Export and session limits

Model Explorer exports the exact active working text through a browser download using a new `.studio-rN.json` filename. Raw JSON can also display the originally imported text. Candidates are never eligible for export. The file remains suitable for reimport and Studio never writes to the original path. A download request marks that active revision as exported because the browser does not report whether the user saved the file. Closing or replacing an unexported active working revision asks for confirmation.

The draft, active revisions and revision history are session-local and disappear when the page session ends. The application stores snapshots in memory. Formal schema validation, unrestricted tree edits, and changes that require rewriting unsupported or protected model structures are outside this editor's scope.
