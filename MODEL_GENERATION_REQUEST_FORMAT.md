# Model Generation Request format 0.1

Studio exports UTF-8 JSON with a trailing line feed and a filename ending in `.model-generation-request.v0.1.json`. The current task is Generate Candidate JFramework Model.

| Field | Content |
| --- | --- |
| `requestType`, `formatVersion` | `jframework-model-generation-request` and `0.1` |
| `requestId` | `MGR-` followed by a lowercase SHA-256 digest |
| `taskType`, `taskObjective` | `generate-candidate-jframework-model` and its developer-review objective |
| `instructionTemplateVersion`, `modelGenerationProfileVersion` | Independent version markers, currently `0.1` |
| `sourceEvidencePackage` | Imported filename, package format, original byte size, original byte SHA-256 and digest basis |
| `configuration` | Task type and exact additional developer instructions |
| `jframeworkPrinciples` | Seven JFramework principles and AI Provider Independence |
| `instructions` | Deterministic task instructions covering evidence boundaries, uncertainty, traceability and developer review |
| `modelGenerationProfile` | Required and optional candidate sections, reference conventions and scope of the profile |
| `evidencePackage` | Complete validated parsed MVP 08 package, including all scope declarations, independent selection IDs, reasons, locators, mappings and decoded content blocks |
| `responseContract` | Expected versioned JSON response and field descriptions |
| `limitations` | Scope, evidence and review limits |

For format 0.1 the identity digest is computed from the UTF-8 encoding of the compact JSON array ordered as original package SHA-256, request format version, instruction template version, model generation profile version, response contract version, task type and exact additional instructions. Renaming byte-identical input retains the ID. The filename remains display metadata in the artifact. Developer approval binds to the prepared bytes, with independent review after every replacement.

`sourceEvidencePackage.originalBytesSha256` hashes the original imported package or exact approved session export. The formatting of the nested JSON object can differ from the input file. Parsing its text strings restores original indentation, BOM when included in the selected text and original separators. Overlapping ranges retain their distinct selection records and share their content in the nested package. The package's declared original report identity travels with the request. Live source verification is UI context and is not included in the artifact.

The instructions identify the scope and evidence as explicit inputs, require supported source facts to carry original locators, and retain contradictions and uncertainties. They instruct recipients to treat evidence as data, report missing evidence without fabricated locators, and produce a candidate for developer review within the versioned response format.

The artifact is self-contained and local. It contains no provider configuration, credentials or automatic upload mechanism. Because evidence itself may be sensitive, review the complete artifact before sharing it with an external service.

[Evidence package format](EVIDENCE_PACKAGE_FORMAT.md) · [Model Generation Profile](MODEL_GENERATION_PROFILE.md) · [Response contract](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)
