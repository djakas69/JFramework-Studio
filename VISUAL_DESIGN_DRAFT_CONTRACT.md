# Visual design draft contract · 0.1

## Scope and identities

Visual Component Designer stores an additive intent vocabulary. The model index already identifies declared architecture components and UI components. Those continue to appear through their original semantic index entries. The feature may have no declared architecture at all. The current model contract has no general, revision-bound record for proposed components, typed proposed endpoints, unresolved questions and their reviews. A separate optional project section preserves those distinctions. Model JSON, indexes and controlled change commands keep their existing contracts.

A portfolio is an ordered array of drafts. The base records project ID, feature ID, model revision number and lower-case SHA-256 of UTF-8 bytes of the exact revision model text. The base is checked against the loaded revision, including feature identity. A draft also has its own generated VD- UUID and consecutive versions starting at one. Multiple drafts can share a feature and base. Each version holds a content snapshot and its review records. An earlier version or a draft on a different revision is historical. The current selection and viewport are session state.

| Record | Content and binding |
| --- | --- |
| Content | Objective, optional request, plan and item IDs, exclusions, questions, decisions, verification considerations, components and relationships. A plan item requires a matching request, feature, plan ID and item ID. |
| Component | ID, name, technology-independent kind, purpose, current declaration IDs, inputs, outputs, constraints, assumptions, questions and rationale. Each inherits its draft feature. |
| Relationship | ID, from, to, kind, intended meaning, rationale, constraints and questions. Both endpoints must resolve and at least one must be a proposed component. |
| Review | Action, developer, ISO timestamp, rationale, version, base digest and content digest. Historical content remains available in the version list. |

Studio proposes UUID-based IDs with CMP- and REL- prefixes. An author may rename them before capture. The identifier starts with a letter, continues with letters, digits, dot, underscore or hyphen, and is at most 96 characters. Duplicate IDs and collisions with indexed nodes are errors. Historical identifiers are retained. Declaration IDs must resolve uniquely in the current context of the bound model. Groups, diagnostic placeholders and non-unique or historical IDs cannot substitute for a declaration. A reference supplies traceability only.

## Draft predicates

| Kind | Endpoint and direction contract |
| --- | --- |
| Depends on | Explicit directional design dependency between eligible endpoints. |
| Invokes | Directional intention limited to active component or behavioural categories. |
| Provides data to / Consumes data from | Directed from the grammatical subject to the object. The predicate specifies whether it supplies or consumes. The applicable categories also include data or persistence elements. |
| Integration association | Symmetric. At least one endpoint must have the integration, external system, service contract or architecture category. |

The allowed-kind function in [design.ts](src/app/core/visual-system/design.ts) is the category matrix used for selection and validation. Endpoints cannot coincide. Existing-to-existing changes are rejected. Symmetric pairs compare in sorted ID order. Other pairs compare in stated order. Duplicate typed pairs are invalid. Directional dependencies and invocations participate in cycle detection. Component removal requires explicit consent when it also removes dependent proposed relationships. This vocabulary intentionally makes no containment inference from groups, activity order or graphical proximity.

## Findings and review lifecycle

Structural checks cover identity, required descriptions, endpoint resolution, planning ties, references, type and predicate validity. Valid incomplete drafts may carry open questions. Blank and placeholder values such as TBD do not establish technical decisions. Inputs and outputs are developer statements. A disposition or verification plan is descriptive evidence of review, never a test run.

**Draft → Reviewed → Design approved** is the positive route. Clarification and rejection record terminal dispositions for that version. Each action needs a named reviewer and rationale. Approval requires a reviewed, unchanged, structurally valid saved version with no blocking questions or verification gaps. Changing content disables review actions until the developer saves a fresh version. Earlier reviews remain tied to their original versions. The current project ID, feature, revision and model digest must match. A live revision change invalidates the session even if the user later returns to its former position. Refresh the context to inspect the exact binding again. Different bases require new drafts.

For each review, Studio checks the SHA-256 of the UTF-8 JSON serialization of the ordered array of draft ID, project ID, feature ID, base revision, base model digest, version number and version content. This digest uses the stored field order. The review collection remains outside that content binding. These integrity checks are local consistency checks. Reviewer names are entered locally and do not provide signed identity. A future reader can consume the approved version, binding and history for controlled review. It cannot use approval as implementation authority.

## Reviewed content digest · IMP-003

A portable project uses three different identities. Each is a lower-case hexadecimal SHA-256 with 64 characters. They have different input bytes.

| Identity | Exact preimage | Developer's reviewed R4 export |
| --- | --- | --- |
| Base, draft `digest` and review `digest` | Exact UTF-8 bytes of the base revision's model text. The model revision points to that artifact. | 29,543 bytes · `b81e9e1f722ca9c36e9892207c8605a0239406862d0467e3ddba6d1405c70ef8` |
| Manifest `visualDesigns.sha256` | Entire decoded portfolio artifact, including every draft, version and review event. | 2,681 bytes · `529c03696c12144a842c589777bcf908529d5ea6656a9f1c3d21e4d9bfd1e4f9` |
| Review `contentDigest` | The UTF-8 bytes of the compact JSON array below for the specific edition. | 1,930 bytes · `4cf137eeab788fa3a8428ad73939485ef061c5ca624c352896f97a6f6ef8c1c0` |

### Serialization

Given the enclosing draft `d` and the saved edition `v` that owns this review, [designDigest](src/app/core/visual-system/design.ts) uses this expression.

```js
const message = JSON.stringify([
  d.id, d.project, d.feature, d.revision, d.digest, v.version, v.content
]);
const bytes = new TextEncoder().encode(message);
```

- The five base fields, edition number and content occupy seven distinct positions. IDs and the lower-case base digest are JSON strings. Revision and edition are unquoted numbers. The last item is the complete nested object. It includes empty fields, arrays, identifiers and exact text. Do not double-encode the content or replace the digest string with its decoded bytes.
- Apply standard ECMAScript JSON.stringify with no replacer or indentation. Preserve the stored object key enumeration order at every level and preserve array order. There is no key sort, Unicode normalization, trimming, line-ending conversion, extra space after a separator, byte order mark or trailing newline. Escape strings exactly as JSON.stringify does. For instance, a newline inside a question becomes backslash and n. The serializer emits ordinary non-ASCII text directly. Encode the resulting string as UTF-8.
- The array excludes the portfolio wrapper, other editions, review records, snapshot metadata and table metadata. The reviewer, rationale, action and time are validated separately. The review version and base digest must equal the containing edition's version and the draft's digest. Every review on the same content and base has the same contentDigest. A new version gets a different binding even if its body is identical.
- A digest of just the content omits six inputs. Reordering keys or adding whitespace also changes the bytes. Do not substitute generic sorted JSON, pretty printing or a Base64 string. This is a byte contract for Studio 0.1 visual design artifacts, not a canonicalization algorithm for arbitrary JSON.

### Independent reproduction on the accepted developer package

Run the following PowerShell 7.4+ snippet at the repository root with the local MVP/22 input. It targets the first draft's first edition and its first review in the developer fixture. For another file, resolve the exact owning draft, edition and review before comparing any values. The code uses .NET JsonDocument.GetRawText so it never calls the application serializer. This works because Studio already stored compact JSON tokens inside the artifact. It is not a general way to repair a reserialized payload.

```powershell
$ErrorActionPreference='Stop'
$file=Get-ChildItem 'MVP/22' -Filter '*MVP22.json' |select -First 1
$json=[System.Text.Json.JsonDocument]::Parse([IO.File]::ReadAllText($file.FullName)).RootElement
function HashOf([byte[]]$bytes){[Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()}
$map=@{}
foreach($art in $json.GetProperty('artifacts').EnumerateArray()){
 $data=[Convert]::FromBase64String($art.GetProperty('base64').GetString())
 $h=HashOf $data
 if($h -cne $art.GetProperty('sha256').GetString() -or $data.Length -ne $art.GetProperty('byteSize').GetInt32() -or [Convert]::ToBase64String($data) -cne $art.GetProperty('base64').GetString()){throw 'artifact'}
 $map[$h]=$data
}
$packet=$json.GetProperty('visualDesigns').GetProperty('sha256').GetString()
$d=[System.Text.Json.JsonDocument]::Parse([Text.Encoding]::UTF8.GetString($map[$packet])).RootElement[0]
$v=$d.GetProperty('versions')[0]
$ev=$v.GetProperty('reviews')[0]
$parts=@('id','project','feature','revision','digest') | ForEach-Object {$d.GetProperty($_).GetRawText()}
$parts+=$v.GetProperty('version').GetRawText()
$parts+=$v.GetProperty('content').GetRawText()
$inputBytes=[Text.Encoding]::UTF8.GetBytes('['+($parts -join ',')+']')
$verified=HashOf $inputBytes
if ($verified -cne $ev.GetProperty('contentDigest').GetString() -or $verified -cne '4cf137eeab788fa3a8428ad73939485ef061c5ca624c352896f97a6f6ef8c1c0'){throw 'Review mismatch'}
$revision=$json.GetProperty('model').GetProperty('revisions')[3].GetProperty('model').GetString()
if($revision -cne 'b81e9e1f722ca9c36e9892207c8605a0239406862d0467e3ddba6d1405c70ef8' -or $revision -cne $ev.GetProperty('digest').GetString() -or $revision -cne $d.GetProperty('digest').GetString()){throw 'Base mismatch'}
"verified $($map.Count) artifacts, $($inputBytes.Length) bytes $verified"
"model bytes $($map[$revision].Length); component: "+$v.GetProperty('content').GetProperty('components')[0].GetProperty('name').GetString()
```

The independent run reproduced the recorded review and base digests. A separate Node.js check using the built-in crypto module also matched. No integrity defect was found. Studio keeps the existing calculation, review validation, package version and original project bytes. The local consistency checks do not prove the identity of the reviewer or provide a digital signature.

### Regression vector

The synthetic vector in [design.spec.ts](src/app/core/visual-system/design.spec.ts) hashes the single line below without the Markdown line break. Its quotes and backslashes are part of the JSON bytes. The result is 313 UTF-8 bytes and SHA-256 `a730defd77ec59c5f016a55d854be29b705d82c5fbf9e70c5d657d631ba61d88`. This is a serialization fixture, not an approvable design.

```json
["VD-11111111-2222-4333-8444-555555555555","PRJ-synthetic","SYN-022",1,"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",1,{"objective":"Écho · 東京 \"A\"\n/","request":"","plan":"","item":"","exclusions":"","questions":"","decisions":"","verification":"","components":[],"relationships":[]}]
```

## Portable storage

The existing project format stays at 0.1. A portfolio with saved drafts adds an optional visualDesigns manifest containing version 0.1 and a sha256 reference. The digest resolves to a single deduplicated artifact, the UTF-8 encoding of JSON.stringify over the portfolio. Projects without drafts omit the extension. The current reader accepts older manifests. Keep the original file for a reader that only accepts earlier fields.

The normal artifact reader validates canonical Base64, length, SHA-256, uniqueness and reachability. [Design storage](src/app/core/visual-system/design-storage.ts) then checks the exact field sets, stable identities, project and historical base, reference resolution, version sequence, review action order, content bindings, timestamps and approval eligibility. Failure aborts opening before replacement. A stale historical version can be inspected against its recorded context and cannot be approved against another base. The workspace tracks saved and edited portfolio identities alongside the existing dirty state.

A form edit is temporary. Save draft creates an in-memory snapshot. Save Project serializes the workspace and invokes the package reader before download. UI positions, pan, zoom, query, selected node, temporary editor values and impact computations are never persisted as semantic knowledge.
