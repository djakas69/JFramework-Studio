# Change Impact Analysis design

## Proposal and state

A proposal contains the selected identity occurrence, the requested change type, an optional description, exploration depth and limits. **Modify Property** requires a direct non-identity property occurrence and a valid proposed JSON value. It preserves the exact current and proposed JSON text. **Rename Identifier** requires a different, non-blank identifier and uses the selected occurrence's existing identifier as the current value. **Remove Element** covers the selected object's subtree. Removing the model root is outside this element-level operation. **Modify Behavior**, **Modify Business Rule**, and **Modify Contract** accept an optional proposed value and a description as developer intent.

The view owns the draft and latest derived result in memory. An edit clears the prior result. Reset clears the draft and selection. Successful replacement and close invalidate the results and proposal via the Model Store import revision. A failed replacement retains the active revision. The proposal and results never change the imported JSON, identity index or reference index.

## Hypothetical reference resolution

The Reference Index exposes each supported declaration's existing category and context. Studio shares the index's scoped resolver for simulation. It keeps reference strings unchanged and compares exact identifiers against candidate occurrences before and after the hypothetical operation. For a rename, the overlay replaces only the selected identity occurrence. For a removal, the overlay excludes every identity in the object's original source range. Declarations inside that range are counted separately as removed declarations. Remaining references are resolved against the surviving candidates, including references at structural locations with no indexed source.

The impacted identifier buckets include the old and proposed values for a rename and all removed identities for a removal. A finding records the original declaration, scope, before and after candidates, resolution and the rule that produced it. A transition may leave zero candidates, introduce ambiguity, change the members of an ambiguous set or expose a unique target. Removing one of several matching occurrences can resolve an ambiguous declaration to its surviving target. Identifier conflicts compare exact values within context and category, using the section for unclassified elements. A repeated identifier in another context does not create a conflict. Property and intent-only proposals report review candidates and have no identity-resolution simulation.

## Traversal and classification

The impact engine reuses MVP 04's cycle-safe, bounded breadth-first traversal over current directed links within the selected context. Traversal can follow incoming and outgoing references. Direct candidates are distinct adjacent occurrences, with individually inspectable parallel edges and directions. Indirect candidates carry the shortest path discovered within the selected view and limits. Each hop retains the source and target occurrences, direction, property, resolution and source location. Cycles do not requeue an occurrence. Distance counts reference hops; the application assigns no severity or risk score.

The focus is the proposal target. Direct and indirect candidates describe reachability in the current snapshot. The impact graph reuses the existing canvas, preserves current arrows and marks reference integrity findings separately. It can add original declarations and conflict occurrences beyond the focus neighborhood if the display caps allow them. It reports findings that are partly or wholly outside the graph. Diagnostic endpoints remain unresolved or ambiguous under the original reference index. Hypothetical before-and-after results are in Overview.

## Verification and manual review

Verification candidates are reachable indexed **Verification test** occurrences, including indirect paths. The index's original classification and explicit edges establish inclusion. Names, phrases or apparent business similarity are ignored. The Verification view shows the scenario and its declared status. It lists existing outcomes separately when `status`, `targetStatus`, or `originalEvidenceStatus` explicitly declares one of `verified`, `passed` or `user verified original`, using trimmed case-insensitive comparison while retaining the original value. These are declarations in the imported snapshot. Studio does not execute tests or confirm evidence. When no candidate can be reached within the view, coverage is unknown.

Manual review includes unresolved, ambiguous and unsupported references around visited elements, structural declarations without an indexed source in the selected context, context exclusions, and depth or size bounds. Intent-only changes also include a developer review finding. If a candidate is present in multiple result views, each view counts its own category independently. An unreachable branch may contain further records. No coverage or functional dependence can be derived from its absence in the bounded view.

## Traceability and limits

Results retain identity offsets and existing source locations. Revision-checked links open Model Explorer, Reference Explorer and Dependency Graph. A declaration's source offset distinguishes repeated occurrences even if their textual JSON paths match. Integrity checks scan affected identifier buckets independently of the graph limits. Depth ranges from one to five. Default limits are 40 visual nodes and 80 bindings, with configurable choices. Ambiguous and unresolved endpoints use the existing graph policy and do not propagate a traversal to a guessed target.

The supplied migration model has declared verification records, but the inspected proposal's reachable graph did not connect it to one under the recognized reference rules. Synthetic fixtures exercise a linked case. The reference source stays unchanged and outside the repository.

## Preparation for Controlled Model Editing

The proposal, scoped resolution overlay, traversal evidence and findings have separate representations. A future editing workflow can revalidate an accepted proposal against the then-current revision, compare expected integrity outcomes and require an explicit write operation. Controlled editing will need a defined editing scope, schema rules, review of unresolved consequences and a way to verify the resulting snapshot.
