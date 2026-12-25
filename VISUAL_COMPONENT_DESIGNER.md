# Visual Component Designer · Studio v0.22.0

## What the view means

Explorer Mode owns the current boundary, perspective, filters, search term, selection and camera. Design Mode opens alongside that retained frame with its own selection and canvas. Return to Explorer to follow another trace or inspect an original. Re-entering Design Mode on the same live base keeps the current form. Save drafts before leaving the workspace. Draft versions live in the workspace until Save Project writes them to disk.

A project and an identified feature with an active revision are required. The header supplies identity, feature and revision. Choose an independent objective or explicitly link a matching business request and optional plan item. Choosing a request can supply the initial objective. Context links do not transition planning state. A selected declaration can seed a reference. Check the reference list and remove out-of-scope traces.

Use **Current model** to remove the overlay. **With proposals** combines a bounded authoritative scope with selected components, proposed connectors and their declaration endpoints. Focus an item to bring it into view. Search by declaration ID or title to narrow the list. The proposal list retains access to items beyond the 19-node and 54-link drawing limits.

| Visible information | Interpretation |
| --- | --- |
| Source facts and approved targets | Original indexed classification and scope. Inspect original text before applying it elsewhere. |
| Existing unresolved or other declarations | Preserve ambiguity, source paths and original status. |
| Amber dashed node or line | Proposed content in one design. Approval retains this treatment. |
| Visual group | Navigation convenience. A group cannot be a proposal endpoint. |
| Reference attached to a component | Evidence or trace context. It establishes no control or data flow. |
| Existing declared edges, computed paths and impact findings | Independently sourced reference and projection data. The inspector explains the original edge. |

## Proposing a change

1. Set the objective, exclusions and uncertainties under **Design objective**. The project and feature are inherited. Keep the optional planning links empty for independent exploration.
2. Choose **Add Component** and supply a name, semantic category, purpose and references. Keep the generated ID or enter a unique ID before first save. Mark missing inputs, outputs, constraints, assumptions and technical questions explicitly. An unfilled field remains unknown.
3. Choose **Add Relationship**. Use **Pick from on canvas** and **Pick to on canvas**, or select endpoints from the same current declaration catalogue and proposal list. Search while picking to pin up to six candidates. Choose a compatible predicate and state the intended meaning. The view omits incomplete proposals until endpoints, type and meaning exist.
4. Select a proposal on the canvas or in the list to inspect it. To remove a component with attached proposal links, review their IDs and confirm the cascade or keep the component. Removal affects the working proposal only.
5. Read **Impact** and the feature context. Resolve findings with the developer. Use **Save draft** for a version, then **Review** for an explicit action. Use **Save Project** to keep a portable copy.

## Impact, limits and authority

The overlay and the current system share the existing semantic projection. The comparison never inserts proposals into the global dependency graph. The overlay contains in-memory view rows with separate keys. A proposed relation has no source-model offset. The inspector retrieves its proposal and version context by ID.

The impact panel separates explicit declaration IDs from indexed containment, semantic references, activity order and workflow transitions. The dependency engine computes paths of up to three hops, 80 nodes and 160 edges per seed. The existing change-impact analysis supplies additional candidate scenarios, evidence context and limitations. Mixed traversal orientations carry no inferred direction. Feature-wide rules and decisions supply possible constraints even when there is no reference path. Their scope requires developer judgement. None of these computations predicts execution, delivery, feasibility or safety.

Unknown data and unresolved constraints remain visible. Explicit questions, unconfirmed assumptions and unspecified contracts can block approval. A discovered cycle prompts review. A developer can explain a deliberate cycle without removing it. Existing test declarations retain their model statuses. The developer records intended coverage separately.

Design review records a developer disposition over an immutable version. It cannot change a reference, workflow, planning request, approved rule, model revision, implementation specification or execution result. There is no route from this overlay to adoption, an agent, an implementation request or an external endpoint. Future controlled adoption must use the existing review and revision process.

See the [draft contract](VISUAL_DESIGN_DRAFT_CONTRACT.md) and [manual guide](MVP_22_MANUAL_ACCEPTANCE.md).
