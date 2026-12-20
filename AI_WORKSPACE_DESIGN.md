# AI Workspace design

MVP 09 prepares a provider-independent request for a candidate JFramework Model. The four views share one page-session store and can be reopened through the sidebar.

| View | Developer workflow |
| --- | --- |
| Input | Load a local MVP 08 Feature Evidence Package or take an immutable snapshot of the exact approved session export. Review package identity, validation, declared report identity and current source verification. |
| Generation Configuration | Review immutable developer declarations and enter additional task instructions. |
| Request Preview | Prepare the versioned artifact and inspect its identity, exact serialized size, scope, instructions, generation profile, evidence mappings, response contract and limitations. Evidence content opens in windows of up to 80 original lines. |
| Review and Export | Review the sensitivity notice and approve this exact prepared request. Enable local download and full JSON copy. Instructions-only copy is available from the preview before approval. |

## Input and verification

The input accepts strict UTF-8 JSON with evidence package type `jframework-feature-evidence` and format `0.1`. Studio rejects malformed UTF-8 or JSON, duplicate JSON object keys, unsupported type or version, invalid required scope and baseline fields, empty selection lists, invalid selection labels, reasons, digests and ranges, and invalid or duplicate selection or block identities. The supported digest representation is 64 lowercase hexadecimal characters as emitted by MVP 08.

Each selection must have exactly one mapping to a valid block. Studio checks the mapping against both the absolute locator and the block-relative interval, checks text line counts and enforces source order without block overlap. It reuses interval planning to check equality of the selected line union and the exported content coverage. Missing, dangling or contradictory mappings and content outside that union block import. Overlapping selections with shared content produce a warning. The imported validation summary remains in the snapshot for context. Structural validation independently determines whether the package can be used.

The package checksum hashes the exact input bytes. A separate declared baseline describes the original report. With the report open, Studio compares the original checksum, byte size and addressable line count, then compares every original decoded text slice against its package block. A missing or unrelated report leaves the source unverified and allows offline preparation. A matching report whose text contradicts the package blocks preparation and export while open. Structural validity and source verification establish neither semantic completeness nor technical correctness.

## Lifecycle and isolation

Selecting a replacement or closing Input clears the snapshot, additional instructions, prepared bytes and approval immediately. A rejected replacement leaves no active input. Configuration edits invalidate the preview and approval before any rebuild. Stale asynchronous results are ignored. Reopening the preview retains an existing prepared request. Review approval holds the exact prepared object, which owns both the displayed JSON size and the Blob used for download. Review remains independent from the prior MVP 08 package approval.

Input, configuration and approval live in memory across application routes until the page session ends. AI Workspace reads the current report for optional verification and calls the existing approved evidence export for session input. It never writes to the model, analysis or evidence package stores. It uses no backend, persistent browser storage or provider-specific API. Package parsing and request serialization use browser memory, while the evidence preview bounds rendered rows.

## Sensitivity and future integration

The request may expose proprietary code, technical details, internal paths or sensitive information. The developer reviews the request before using it with an external service. No automated secret detection, sanitization, external execution, response import or model application is provided. The versioned request and response artifacts define the boundary for a future provider adapter, which would require its own execution and review workflow.

[Evidence package format](EVIDENCE_PACKAGE_FORMAT.md) · [Request format](MODEL_GENERATION_REQUEST_FORMAT.md) · [Model Generation Profile](MODEL_GENERATION_PROFILE.md) · [Response contract](AI_MODEL_GENERATION_RESPONSE_FORMAT.md)
