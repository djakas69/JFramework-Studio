# Visual Workflow Designer

Workflow Designer reads the active JFramework model. Adopted target workflows use the same `behaviourModel.workflows` collection as observed workflows. The designer projects both into a diagram and an accessible element list. The visual session holds only the draft, selection and camera. Model Store owns the working model and revision history.

## Model representation

The extension adds a target workflow object with the following fields. Existing workflow objects, including legacy `steps`, `operations` and exception declarations, remain valid. Studio presents their declared ordering, descriptions, branches, evidence and exception handling. Dashed connectors show adjacent entries in a declared legacy activity list. Solid connectors show explicit transitions with uniquely resolved endpoints. Legacy sequence connectors belong only to the diagram.

| Property | Meaning |
| --- | --- |
| `id`, `name`, `description` | Stable Studio-assigned identity, developer name and optional description |
| `classification` | `developerIntent` on an adopted target |
| `businessRuleIds` | Zero or more distinct references to existing current business rules |
| `governingDecision` | Decision ID and exact approved revision from this adoption |
| `nodes` | Objects with stable `id`, `kind`, `name` and `description`. Supported kinds are `start`, `activity`, `decision` and `end`. |
| `transitions` | Objects with stable `id`, explicit `from` and `to` node IDs in the same workflow, and `condition`. Conditions are developer-authored text on outgoing decision transitions. Other transitions use an empty string. |

Node and transition IDs are unique against the working model and within the workflow. Removing a draft node removes its incident draft transitions. Draft node positions are presentation state. Moving a node, zooming, panning or running layout changes no approved payload or model revision.

A valid target has exactly one start and one end. Start has no incoming transition, end has no outgoing transition, and start and activity nodes each have one outgoing transition. Decision nodes require at least two non-blank, distinct conditions. All nodes must be reachable from start and the directed graph must be acyclic. Studio resolves rule and governing decision references and checks the authored graph at the deterministic request boundary. Conditions are labels for review. Studio does not evaluate conditions or establish that branches are mutually exclusive or exhaustive.

## Review and adoption

The visual draft is checked and then analyzed using existing Change Impact traversal rooted at associated business rules. Direct means a confirmed reference connects the scenario to an associated rule. Indirect means traversal reached the scenario through other declared links. Neither distance establishes semantic impact on a test or its execution. Existing business rule statements, prior decision bindings and verification declarations remain intact. Verification assessments and notes carry forward from the prior review and may be updated explicitly in the new review.

After explicit Developer Intent approval, the shared project-bound `jframework-model-evolution-request` 0.1 envelope uses provider `studio-deterministic-target-workflow`. The request binds the exact authored fields, rationale, approval history and adopted base identity. The provider appends the workflow and one approved `Add` decision while preserving the original model bytes outside those insertions. It adds the workflow collection when absent and requires an adopted base with an established developer decision collection. The existing model comparison independently calculates changes and checks trace coverage for both additions. The reviewed candidate still requires explicit decision assessment, candidate acceptance, acknowledgment and replacement authorization. A project or revision change invalidates pending authorization.

Project package format 0.1 remains in use. Studio v0.17.0 validates v0.15.0 and v0.16.0 projects through their existing import paths. Packages with an adopted target workflow require a Studio version that supports its deterministic provider. The project saves the complete ancestry and exact artifacts for each adoption. Drafts and diagram positions remain session-only. MVP 17 supports new target workflows, up to 50 nodes and 100 transitions each. Editing previously adopted workflows, runtime execution and BPMN are outside this operation.
