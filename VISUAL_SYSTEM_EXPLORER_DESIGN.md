# Visual System Explorer · v0.21.0

## Extension in MVP 22

[Visual Component Designer](VISUAL_COMPONENT_DESIGNER.md) consumes the current scope and declaration offsets in an explicit mode. Explorer continues to read the accepted projection. The shared canvas has optional proposal styling, and draft links exist only in the comparison graph.

## Ownership and scope

Project Workspace supplies identity and the active revision. The existing model store and semantic index supply declarations, locations, scoped reference resolution and historical context. The Explorer projects one active feature at a time. A future feature selector can bind a different model and index at the projection boundary. The current import format supplies a single feature. Coverage describes indexed declarations and explicit scope limits. Missing declarations cannot establish the absence of functionality in the application.

## Reading the graph

- The overview groups declarations by category. Dotted links and group cards are navigation aids. Only explicit architecture declarations count as architecture.
- Containment follows nested JSON declaration locations. Identity offsets distinguish duplicate IDs. Semantic links retain reference locations, resolution and target scope. A missing unique target remains an issue. Index coverage exposes unbound references.
- The workflow projection supplies explicit transitions and ordered activities. Adjacent steps indicate list order only. Neither ordering nor a diagram establishes runtime branches, data movement or exception paths.
- Authority uses declaration classification, decision status and revision binding. Related rules and verification scenarios are reference context. Check original scope and evidence before interpreting them. Execution requires independent evidence.
- Computed paths reuse the dependency graph. Each path exposes its hops. Mixed orientations indicate neighbourhood connectivity. No runtime or source dependency follows from that computation.

## Search and relationship focus

The current frame stores the scope independently from explicit selection. An empty selection keeps the scope available in the inspector and leaves the graph at full opacity. Changing the lens clears the selection and refits the new results. Returning to an ancestor restores its saved frame. Exact ID restricts the declaration predicate while the boundary remains pinned independently.

Markers use the renderer's node intersections at the two bound endpoints. Computed paths with mixed orientations carry an undirected flag. Undirected links and dotted visual groups use smaller filled circles at both endpoints. Dotted membership lines suppress repeated labels until selected. Zoom compensation adjusts marker scale within bounds. A crossing does not create an endpoint.

## Future work · IMP-004

Compact, horizontal, vertical and radial layouts, advanced obstacle avoidance and better large-graph visualization are deferred. The current automatic layout can still place a link behind a node. Use relationship selection to identify the actual endpoints.

## Scope, layout and inspection

A perspective presets filters over one projection. Search the overview for individual results across the feature. Inside a declaration the anchor remains visible and filters constrain its neighbours. Direction and depth apply to traversal. The inspector retains reference context even for hidden endpoints. A breadcrumb returns to an existing ancestor on a cycle.

A page renders one anchor plus up to 18 neighbours and 54 links. Indirect expansion stops at three hops, 80 nodes or 160 edges. Use filters, paging and refocusing when the boundary indicator appears. Index construction still processes the complete loaded model.

Cytoscape renders a disposable graph. Selection highlights endpoints independently of layout. The adjacent lists provide keyboard access. Scope frames retain selection, filters, page and camera in memory for the current model session. Project files contain no Explorer state. Module links supply model locations or existing planning context where available. Destination modules retain their own selection and validation rules.

The projection, scope calculation and canvas have separate interfaces. A future designer could consume selected declaration identities and original locations. Any mutation would require a separate validated command path. The current Explorer has no editing, approval or execution commands.
