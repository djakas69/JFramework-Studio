# Dependency graph design

## Graph library

| Candidate | Evaluation |
| --- | --- |
| Cytoscape.js | Bundled TypeScript declarations, Canvas rendering, a built-in directed breadth-first layout, arc separation for parallel edges, node and edge events, and viewport controls. A standalone Angular component can mount and destroy the renderer through its normal lifecycle. The MIT package adds one dependency with zero runtime dependencies of its own. [Documentation](https://js.cytoscape.org/) · [Package and license source](https://github.com/cytoscape/cytoscape.js) |
| Sigma.js with Graphology | MIT-licensed WebGL renderer with TypeScript support and good potential for larger graphs. An Angular wrapper can own its lifecycle. Directed multigraph storage, layout and parallel edge rendering would require coordinating Graphology, layout tooling and renderer configuration, with WebGL availability as an additional runtime consideration. [Sigma.js documentation](https://www.sigmajs.org/) · [Graphology documentation](https://graphology.github.io/) |

Studio uses **Cytoscape.js 3.35.1**, pinned in the lockfile. The MIT license permits commercial use subject to its notice terms and requires no paid license. npm reported zero known vulnerabilities at installation. The renderer is lazy-loaded by the Dependency Graph and Change Impact Analysis routes. It consumes plain derived node and edge data, draws on a locally owned canvas, and never fetches a model or runs reference recognition.

## Projection and identity

`SemanticModel.index` remains the sole source of elements and references. The projection groups existing eligible references into incoming and outgoing adjacency lists. Each node is keyed by its identity-property source offset within the active import revision. Repeated identifiers, duplicate JSON members, and historical and current occurrences remain distinct.

Each visual edge is keyed by its source identity offset and the original reference value offset. It holds the original reference object, including its property, direction, path and resolution, with the exact source and target occurrences. Parallel references keep their own keys and curved edges. Resolved source bindings that cross contexts are excluded. Existing unresolved and ambiguous semantic records use dashed amber endpoints, which have no element identity and cannot be traversed. Evidence, artifacts, lineage, external resources and unsupported reference shapes stay in Reference Explorer. References without an indexed source also remain there and are counted in the graph notice.

Graph, Reference Explorer and Model Explorer links carry only the import revision and source offsets. Model Explorer links preserve the exact identity occurrence when returning to either dependency view. Replacement and close invalidate the old graph state. The original source text and model values remain unchanged.

## Traversal and filters

Direct entry starts without a graph. A focus element opens depth one in both directions. Traversal runs breadth-first over selected incoming, outgoing or combined adjacency lists. Visited occurrences are queued once, so cycles and parallel edges cannot produce repeated traversal. An already visible endpoint can still receive each distinct edge. In both-directions mode, a path can traverse different directions at successive hops while drawn arrows preserve original reference direction.

Expanding a visible node adds it as another traversal root with its own depth budget. Changing focus drops those extra roots. Reset graph clears focus, expansion roots, query, filters and limits. Reset view reapplies layout and fitting without changing graph data.

Category, section, declared status and context require exact matches on neighboring element records. The focus is retained as an anchor even when it fails a filter. Additional expansion roots must match the element filters. Property and resolution compare against the original reference records. Filters apply during traversal, so a hidden intermediary cannot make a later element reachable. Diagnostic endpoints have no element fields. Reference filters apply to their edges. The visible inspector lists the projection's incoming and outgoing references for the selected element, including those outside the current canvas view.

Depth is configurable from one to five. Default limits are 40 visual nodes and 80 edges. Users can choose 15, 40 or 80 nodes and 30, 80 or 160 edges. Diagnostic endpoints count toward the node limit. Ordered discovery controls which edges fit. Filtered, depth-hidden and limit-hidden counts cover distinct relationships encountered around visible nodes. The counts do not estimate the remainder of an unreachable branch. The canvas indicates when limits omit content. Unresolved status comes only from the Reference Index.

## Performance and limitations

The supplied reference rendered a focused view with six elements and ten edges, including separately selectable parallel references. Chrome checks covered 1440, 390 and 320 px viewport widths. The graph route's production chunk is about 481 kB before transfer compression.

The synthetic fixture creates 6,000 proposals and 5,999 directed references into one hub. The JSON is 447,791 bytes. On the local Windows workspace using Node.js 24.24.0, median times across five runs after a warm-up were **115 ms** to parse and build the semantic index, **3.4 ms** to build adjacency lists and **1.9 ms** to generate the focused graph. These timings exclude browser rendering. Default limits produced 40 nodes and 39 edges and reported 5,960 hidden references. The test checks counts and caps without requiring a machine-specific time threshold.

The directed breadth-first layout can place cyclic and reciprocal edges back toward earlier levels. Dense views can need zoom and pan to separate labels. The keyboard-operable visible-node and edge list provides an alternative to canvas selection. The browser still holds the full model and indexes in memory. The results characterize these fixtures and this environment.

Future impact analysis can reuse the occurrence identities, indexed directions and bounded traversal. It will need separately defined propagation rules, model evidence and validation criteria. Reachability alone describes declared links.
