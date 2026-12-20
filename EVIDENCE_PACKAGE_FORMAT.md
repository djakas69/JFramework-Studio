# Feature Evidence Package format 0.1

The export is UTF-8 JSON with `packageType: "jframework-feature-evidence"` and `formatVersion: "0.1"`. Its filename ends in `.evidence-package.v0.1.json`. This schema identifies an intermediate workflow artifact.

| Field | Content |
| --- | --- |
| `featureScope` | Developer-entered feature metadata, included, excluded and mocked functionality, limitations, open questions and notes |
| `baselineArtifact` | Bound report filename, original byte size, original SHA-256 and one-based addressable line count |
| `evidenceSelections` | Stable package-local IDs, display labels, exact locators, optional structural categories and explicit symbol IDs, and developer selection reasons |
| `selectionMappings` | Mapping from each selection ID to a content block and its one-based inclusive line interval within that block |
| `content` | Disjoint, source-ordered blocks with local IDs, original one-based inclusive coordinates and verbatim text |
| `validationSummary` | Structural findings with separate blocking and warning counts |
| `limitations` | Explicit restrictions on package interpretation and sensitivity |

Each locator retains `filename`, `sha256`, `startLine` and `endLine` exactly as captured. Its range identifies original report lines. The mapping coordinates are relative to the beginning of a content block. For example, an original range 24–29 in a block starting at original line 20 maps to block lines 5–10.

The union of selected ranges determines the content blocks, including the original separator following each last selected line where it exists. Reading the exported JSON strings restores the original decoded text, including mixed line endings, indentation, and any selected leading BOM. JSON escaping does not change the decoded content. Adjacent ranges may share a block. No unselected gap is included. Each original selection remains an independent record even if it shares all of its text with another selection.

Interpretation workflows can cite evidence IDs together with the artifact digest and original line coordinates. Developers can add more explicit selections to the same in-session draft and retain the existing selection IDs, notes and open questions. Changes require a fresh review and export. AI Workspace imports a validated snapshot of format 0.1 for use in a model generation request. [AI Workspace design](AI_WORKSPACE_DESIGN.md)
