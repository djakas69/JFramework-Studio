# Reference analysis

The reference model contains typed model relationships, source evidence locators, artifact names, historical lineage, and an external resource location. Classification uses property names and structural locations observed in the supplied model. Values are retained as declared and shown as text.

## Semantic recognition rules

The table uses `*` for an array item. Paths are absolute from the model root, with the initial `legacyModel/` removed when applying rules to historical collections.

| Declared property or structural path | Expected value | Target category |
| --- | --- | --- |
| `relatedIntent` | String | Intent proposal |
| `relatedRule` | String | Business rule |
| `relatedContracts` | Array of strings | Service contract |
| `featureScope/real` | Array of strings | Service contract |
| `useCaseModel/*/trigger` | Array of strings | UI action |
| `architectureModel/*/adapter` | String | Architecture component |
| `userInterfaceModel/screens/*/components/*/action` | String | UI action |
| `userInterfaceModel/actions/*/triggers/*/component` | String | UI component |
| `userInterfaceModel/actions/*/workflow` | String | Workflow |
| `userInterfaceModel/targetLanding/logout` | String | UI action |
| `userInterfaceModel/targetLanding/screen` | String | Screen |
| `behaviourModel/workflows/*/trigger` | String | UI action |
| `behaviourModel/fallbacks/*/operation` | String | Workflow operation |
| `developerIntent/proposals/*/exception`, `developerIntent/proposals/*/exceptionTo` | String | Intent proposal |
| `functionalVerificationModel/scenarios/*/basis` | String identifier | Workflow, business rule or technical finding |
| `functionalVerificationModel/scenarios/*/governingDecision/decisionId`, `businessRules/*/governingDecision/decisionId` | String identifier with a sibling positive safe-integer `revision` | Developer decision at that exact revision |
| `businessRules/*/sourceModelReferences/*` | String identifier per item | Source model element |
| `developerIntent/decisions/*/targetRuleIds/*` | String identifier per item | Business rule |
| `developerIntent/decisions/*/modelLocations/*` | String identifier or JSON Pointer per item | Source model element, intent proposal, developer decision or verification test |
| `developerIntent/decisions/*/relatedDecisionIds/*`, `developerIntent/scopeChangeProposals/*/decisionId` | String identifier | Developer decision |

Each non-blank string becomes a separate reference. An array with mixed content produces unsupported records for malformed items and preserves valid items. An empty array contributes zero references. The reference location identifies the value or array item. The nearest enclosing indexed object supplies source elements where present, including all identity occurrences for that object. References without an identified source retain their structural source location.

Resolution compares exact identifiers within the required category and source context. References beneath `legacyModel` are historical. Outside that branch, a source with only historical identities is also historical. Other sources are current. Zero candidates gives **Unresolved**, one gives **Resolved**, and multiple give **Ambiguous**. Only resolved semantic references contribute incoming edges. The index reports all ambiguous occurrences. It applies no fallback across categories or version contexts.

Source model elements include use cases, concepts, architecture components, screens, UI components and actions, workflows and their operations, business rules, service contracts, and technical findings. Scenarios in the `scenarios` collection share the existing **Verification test** category with the legacy `tests` collection. Entries in `developerIntent/decisions` use the **Developer decision** category. The index uses their declared revisions to filter governing-decision candidates. A different or missing target revision produces an unresolved revision-mismatch diagnostic. A malformed governing declaration is unsupported. Bare decision IDs have no revision constraint and are ambiguous if multiple decisions match in context.

An explicit JSON Pointer in `modelLocations` can select an indexed element or a property under it. A pointer under the legacy branch may use a path relative to that branch. The selected owner must still match the allowed categories and context. Scope-change proposals without an identity retain the link in the target decision’s incoming list and can be inspected at their source location. The graph requires an indexed source and does not synthesize nodes for such declarations.

Reference Explorer, Dependency Graph and Change Impact Analysis use the same index. The FEAT-001 reconciled candidate has **40 indexed occurrences and 20 resolved semantic references**, including TEST-005 → BR-002 and TEST-005 → DI-001 revision 13. Bidirectional rule and decision relationships can form cycles. Graph traversal tracks visited occurrences and edges, so a cycle does not repeat either. Impact analysis lists reachable verification scenarios as candidates for review.

## Provenance and uncertainty

| Kind | Recognition |
| --- | --- |
| Source evidence | `artifact` and `source` inside `evidence`, `additionalEvidence`, `componentEvidence`, `runtimeVisualEvidence`, or `runtimeEvidence` containers. Artifact values may equal a baseline identifier and remain evidence records |
| Artifact | Other `artifact` fields, `metadata/baseline/filename`, localization resource files, and screen component or background variant assets at their observed paths |
| Historical lineage | `metadata/parentArtifact` and `metadata/previousLineage/artifact` |
| External resource | A valid absolute HTTP or HTTPS URL at `externalContracts/baseUrl/value`. Studio displays the URL and makes no request to it |
| Unclassified candidate | `behaviourModel/workflows/*/onUnhandledException/target` and undeclared object property names that equal `ref`, `refs`, `reference`, `references`, `targetId`, or `sourceId`, or end in `Ref`, `Refs`, `Reference`, or `References`, outside evidence containers |

Lineage and evidence take precedence over model-link recognition. Artifacts, evidence and lineage have no model-target resolver. An unclassified property or unsupported value shape is reported with its source location. Ordinary text, workflow steps, bindings, route fragments, embedded IDs and verification descriptions produce no links by text matching.

Evidence can pair an artifact locator with source line information. Line ranges, checksums and revision metadata remain available in the original JSON and are not indexed as independent links.

Question references in developer decisions, evidence selection IDs and package locators refer to their owning artifacts. They contribute no internal model edges. Controlled Model Editing protects governing-decision declarations and developer decision and scope-change records. It leaves positional pointers intact on rename and revalidates their bindings on the prepared candidate. A removal that would break or retarget a previously resolved link is rejected.

Under these rules the supplied model has **192 indexed identity occurrences** and **67 recognized semantic references**. Of these, **65 resolve**, **2 are unresolved**, and **0 are ambiguous**. All 49 identifier reuse groups are cross-context reuse. The unresolved references are historical use-case and workflow triggers for which the historical UI-action collection has no target. A matching current UI action is insufficient evidence of an intended cross-context relationship. The historical exception target shape also lacks a declared target convention and is reported as unclassified.

The diagnostic counts describe these recognition rules and do not establish overall schema validity. A future schema should give each reference an explicit kind, target category and scope, and specify whether it may cross snapshots. Evidence, artifacts and external resources should have typed locators distinct from model element references.
