# Design-to-Implementation Handoff · MVP 23

## Architecture

Visual Component Designer opens Design Handoff for a saved design. The route resolves the project and version from the workspace. Explorer remains read-only. The input projection rebuilds the semantic index on the bound revision and uses Designer validation and impact analysis. Source observations, approved targets, other declarations, overlays, declared links and bounded computed paths have different authority. Follow a declaration or local evidence link to check its origin. Neighbours are possible impact only. A candidate test establishes no coverage or execution.

Clarification permits a structurally valid saved proposal with open questions. An independent proposal keeps empty planning references. Explicit links stay attached to their request, plan and item. Existing declarations seed the scope. Requirements from the overlay remain proposals. The optional visual scope in the MVP 20 specification identifies the design ID and version. The visual snapshot binds its reviewed digest, review events, base and planning inputs. Exact approval, resolved contracts and verification considerations allow draft preparation. MVP 20 still computes readiness, records review and requires explicit authorization. A new edition requires a new review. The handoff calls the same authorized-document gate and compares the rebuilt request and inspected bytes again on download.

Save Project captures previews and download events. A fresh request never overwrites a previous one. Historical inspection uses stored bytes even when a new working revision, design edit, planning change or specification regeneration blocks export. No adoption, test execution, deployment, provider contact or response import occurs. Developers must check free text before sharing. Scoped projection and pattern filtering cannot identify every possible secret. Withheld lines are reported and block implementation. Inspect evidence locally. Advanced routing and execution remain outside this workflow.

## Request JSON and integrity contract

The authoritative file has type jframework.design-handoff and formatVersion 0.2 for new requests. Existing 0.1 requests retain their original declaration allowlist during replay. The project manifest remains at 0.1. The authorized specification comparison uses the original specification projection, with the expanded context derived separately from the same digest-bound revision. Workflow list order is declaration order only. Exception handlers stay separate. Only explicit transitions establish endpoints and declared conditions. Sensitive lines carry [redacted] and a withholding notice. Preserve insertion order. Use the exact bytes of UTF-8 JSON.stringify(body, null, 2) followed by one LF, without BOM or newline conversion. Hash the whole file, including requestId (HO- plus UUID), created (UTC ISO), purpose, instructions, trust boundary, context, specification, authorization, deliverables and limitations. The lowercase SHA-256 lives outside the body. Run Get-FileHash -Algorithm SHA256 on the downloaded file and compare with the preview. Parsing and sorting keys changes the byte contract.

* clarification-research-only carries questions, evidence limits and requested recommendations. Both authorization and specification are null. No code or project changes are permitted.
* authorized-implementation includes the authorized edition projection, exclusions, source declarations, requirements, decisions, contracts, verification, exact review and authorization. The specification hash covers the existing {id, version, content} envelope using the same pretty JSON encoding. Review and authorization reference that hash. The visual content digest follows [the Designer contract](VISUAL_DESIGN_DRAFT_CONTRACT.md). Model SHA-256 covers the original revision bytes. The linked request fingerprint uses UTF-8 compact JSON.stringify(request) without LF, or the empty string for independent designs.

The optional designHandoffs manifest contains version 0.1, ordered records and historySha256. Each record references the request artifact by sha256 and holds exports in append order (requestSha256 and timestamp). The history digest covers the records array alone with the same two-space serialization and final LF. A download event records a browser download request. It cannot confirm file delivery. In Node, reproduce the history check with:

```js
const fs = require('node:fs');
const hash = bytes => require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const project = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const manifest = project.designHandoffs;
const json = value => JSON.stringify(value, null, 2) + '\n';
if (hash(json(manifest.records)) !== manifest.historySha256) throw Error('History');
for (const row of manifest.records) {
  const a = project.artifacts.find(x => x.sha256 === row.sha256);
  const bytes = Buffer.from(a.base64, 'base64');
  if (bytes.length !== a.byteSize || hash(bytes) !== row.sha256 ||
      bytes.toString('base64') !== a.base64 ||
      !bytes.equals(Buffer.from(json(JSON.parse(bytes))))) throw Error('Request');
  console.log(JSON.parse(bytes).requestId, row.sha256, row.exports.length);
}
```

Open validates the artifact table and cross-checks the originating revision, review prefix, approval and specification before replacing the workspace. A superseded planning fingerprint is historical. When the original planning snapshot is unavailable it cannot be independently reconstructed. Digests detect inconsistency, not author identity. Keep the original trusted package for comparison.
