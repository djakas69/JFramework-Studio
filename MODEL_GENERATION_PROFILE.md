# Model Generation Profile 0.1

The generation profile turns observed reference model and Model Explorer conventions into instructions for candidate generation. Its required fields belong to this workflow. A complete canonical JFramework schema remains to be established. The request embeds the profile so external agents can use it independently.

| Required section | Candidate convention |
| --- | --- |
| `metadata` | Give the feature and candidate status. Declare the original baseline as an object with its identifier, filename and SHA-256. |
| `featureScope` | Preserve the supplied developer scope, declarations and explicitly named boundaries. |
| `traceability` | Retain original evidence locators and their relationship to the response traceability entries. |

| Optional observed sections | Use when supported |
| --- | --- |
| `useCaseModel`, `conceptualModel`, `architectureModel` | Use cases, relationships and architectural boundaries or components |
| `dataModel`, `userInterfaceModel`, `stateModel`, `behaviourModel` | Supported entities, interactions, states and flows |
| `businessRules`, `externalContracts`, `developerIntent`, `technicalFindings` | Evidence-backed rules, known contracts, explicit intent and observations |
| `functionalVerificationModel`, `interpretationPolicy` | Proposed checks and the distinction between facts, interpretation, intent and proposals |
| `legacyModel`, `sessionPolicy`, `runtimeEvidence` | Separate historical records, session behavior and supplied runtime observations |
| `openQuestions`, `consistencyReview`, `implementationReadiness` | Unresolved decisions, contradictions and readiness gaps for review |

Use a JSON object at the root and preserve section casing. Give candidate elements distinct, stable string `id` values. Historical records can use `originalId` and belong under `legacyModel`. A model-native evidence locator can use an `evidence` object with `artifact` set to the declared `metadata.baseline.id` and `lines` set to the original inclusive coordinate pair. Provide the required traceability records in the response envelope for every source-specific factual claim.

For explicitly declared model relationships, use the paths and target categories in [Reference analysis](REFERENCE_ANALYSIS.md). In a reconciled model, a `governingDecision` on a business rule or verification scenario carries the approved `decisionId` and exact integer `revision`. Scenario `basis` points to a workflow, business rule or technical finding by its declared identifier.

Omit sections with unsupported content. Use conditional language for interpretations. Keep reported observations separate from target proposals and explicit developer intent. The candidate stays pending developer approval and implementation readiness review. Proposed checks belong in the model as proposals. Execution claims require supplied runtime evidence, and the generation workflow does not claim that verification tests ran.

[Model structure analysis](MODEL_STRUCTURE_ANALYSIS.md) · [Reference analysis](REFERENCE_ANALYSIS.md) · [Response contract](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)
