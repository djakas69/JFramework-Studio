# Semantic model analysis

The supplied reference was analyzed locally as data. This document describes the observed structure and conventions. The reference itself remains outside the repository.

## Identity and context

Active records use non-blank string `id` values. Historical records under `legacyModel` use `originalId`, often reusing identifiers that also appear in active collections. Reuse occurs across use cases, concepts, architecture components, workflows, operations, business rules and verification tests. The observed reuse represents distinct record occurrences. Studio keeps both contexts and reports their overlap separately from within-context conflicts.

The semantic index emits one entry per non-blank string identity property on an object. It stores the object's JSON path and offset and the occurrence's identity property path and offset. Two properties can share a JSON path and still have different source offsets. Objects under `legacyModel` and occurrences of `originalId` are historical. Other `id` occurrences are current. If both keys appear on an object, the index retains both occurrences. Numeric identifiers remain available in the generic inspector. Their semantic role is unspecified in this reference.

## Categories

Categories come from exact collection paths, using `*` for array items. The same paths apply inside `legacyModel` for historical records. An unfamiliar collection containing an identity property appears as **Other element**, using its top-level section as the local diagnostic scope.

| Collection path | Index category |
| --- | --- |
| `metadata/baseline` | Source baseline |
| `useCaseModel/*`, `conceptualModel/*` | Use case, concept |
| `architectureModel/*` | Architecture component |
| `userInterfaceModel/screens/*`, `userInterfaceModel/screens/*/components/*`, `userInterfaceModel/actions/*` | Screen, UI component, UI action |
| `behaviourModel/workflows/*`, `behaviourModel/workflows/*/operations/*` | Workflow, workflow operation |
| `businessRules/*`, `externalContracts/services/*`, `developerIntent/proposals/*` | Business rule, service contract, intent proposal |
| `technicalFindings/*`, `functionalVerificationModel/tests/*` | Technical finding, verification test |
| `runtimeEvidence/providerTransportTests/*`, `openQuestions/*` | Transport evidence, open question |

Display text uses the first non-blank string in the applicable field priority. Names use `name`, `sourceName`, then `label`, with the identifier as the UI fallback. Descriptions use `description`, `statement`, `meaning`, `responsibility`, `scenario`, `change`, `remaining`, then `conclusion`. Declared status uses `status`, `targetStatus`, then `targetProtocolStatus`. Original values and the chosen status property remain visible. Other status fields, including original evidence status and numeric HTTP statuses, remain available in the JSON inspector.

## Scopes and limitations

Identifier string comparisons are exact and case-sensitive, with whitespace retained. Repeated identifiers are checked independently by context and known category. For unclassified elements the scope is their top-level section. A repeat within the current scope can make a typed reference ambiguous. Repeats within historical scope and reuse across current and historical scope are reported separately. Categories and context are derived from structure and identity fields. Identifier prefixes, record descriptions, and similarly named fields play no part in classification.

A future schema should declare collection kinds, identifier types, uniqueness scope, aliases, a snapshot or revision identifier, and any supported cross-snapshot relationships. It should specify which status vocabulary applies to each field and how duplicate JSON member names are handled.
