# JFramework reference model structure

The supplied reference is a UTF-8 JSON file with an object root and 22 top-level properties. This analysis describes field names and structure. The supplied model is kept outside the repository.

## Metadata

The `metadata` object declares `modelVersion`, `feature`, `status`, `date`, `sourceTechnology` and `migrationMode` as strings. `targetTechnology` is an object with frontend and backend fields. Additional metadata includes principle text, baseline details, parent artifact information and lineage records.

Overview displays `feature` under **Feature**. The reference has no explicit `applicationName` or `description` in metadata. The overview checks those exact keys when other imports provide them. Date, baseline and lineage stay accessible in the tree and Raw JSON. File name and byte size come from the browser file selection.

## Observed sections

| Root value shape | Observed section names |
| --- | --- |
| Arrays of records | `useCaseModel`, `conceptualModel`, `architectureModel`, `businessRules`, `technicalFindings`, `openQuestions` |
| Objects with nested records or arrays | `metadata`, `featureScope`, `dataModel`, `userInterfaceModel`, `stateModel`, `behaviourModel`, `externalContracts`, `developerIntent`, `functionalVerificationModel`, `traceability`, `interpretationPolicy`, `legacyModel`, `sessionPolicy`, `runtimeEvidence`, `consistencyReview`, `implementationReadiness` |

Identity and labels vary across records. Many active records use `id`, while several legacy records use `originalId`. Some records have `name`, and others use fields such as `description`, `statement` or `scenario`. Status fields appear in metadata and some records, and verification records can also have distinct status fields such as `targetStatus`.

The observed root section names are recognition hints. Their internal content is inspected generically, including lineage, embedded contracts, evidence and any other fields with no specialized view. An unrecognized section name remains a normal tree node. Future files can omit observed sections or contain new ones.

## Structural validation

- An unreadable or non-UTF-8 file, empty content, invalid JSON syntax or a non-object root produces an import error. A leading UTF-8 BOM is retained in the original text and skipped during syntax parsing.
- An object with no identifiable overview metadata or no recognized root sections can still open with warnings. A scalar under a recognized section name also produces a warning. These checks use observed names and generic JSON types as structural hints.
- Repeated property names produce a warning. The tree and source text retain every occurrence.
- The browser holds the full file and parsed tree in memory. Parsing very deeply nested JSON can fail at the parser's stack limit. The current views render the visible rows directly.
- The checks cover structure only. They do not validate model semantics, version compatibility, declared types inside model sections, ID uniqueness, referenced IDs, evidence sources or verification claims.

## Potential schema improvements

- Define a versioned schema identifier and explicit metadata types. Specify whether the model describes an application, a feature or both.
- Define identifier scope, legacy identifier conventions and reference rules across sections.
- Document status vocabularies per section and distinguish model readiness, review status and verification outcomes.
- Define reusable shapes for evidence and provenance, and an extension policy for additional fields.
- Specify a policy for repeated property names so schema validators and downstream consumers agree on their treatment.
