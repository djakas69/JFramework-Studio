# Solution Designer · MVP 19

## Manual acceptance

1. Open a copy of the local R4 MVP 18 project in Projects. In Business Requests open the independent login audit request. Use the Solution Designer link on **Resolve technical decision**. The request-level link also offers an item selector. The local sample calls this request **Dedicated Login Audit Database**. Use its saved wording.
2. Check the original proposal, rationale, research state and prerequisites. Prepare a request, expand its context and check R4, the selected workflow and activity, technical question, evidence, and BR-003. The existing logging rule applies to application logging. A policy for independent audit storage requires a separate proposal. Verify that scenario execution remains unestablished.
3. Export the exact request. From the repository root run the following command with the actual path and a new local destination outside the repository. The example contains fictional options and no external research. Its empty origin and placeholder digest intentionally require binding to each new export.

   ```sh
   node MVP/19/bind-fixture.mjs "path/to/download.request.json" "path/to/response.json"
   ```

4. Import that response under the same design. Inspect synchronous persistence, asynchronous delivery and a dedicated service. Inspect the sources and limitations. Try importing the same file twice and confirm there is only one response. A changed digest should also fail.
5. Enter a rationale, choose Prefer and record the review on one option. Check that the plan has no link until you explicitly incorporate the preference. Return to the item to check the proposal, link, rationale, dependencies and remaining questions. The original research and handoff conditions still apply.
6. Save Project to a new file. Open it in a fresh profile and check history, the original advisory file, the decision and the active revision. For a negative test, edit a prerequisite's constraints in a disposable copy. The old design becomes historical. Prepare a new request to evaluate the new scope.

## Local exchange · 0.1

The request type is `jframework.solution-design-request`. Each preparation creates a distinct immutable record. The exported JSON includes the exact expected response shape. Supplementary text is optional. No provider account, network call or automatic submission is involved.

- `origin` binds fresh design and request IDs to the project, feature, business request, plan, item and revision. The model digest covers the UTF-8 revision text. The planning digest covers the JSON serialization of the business request without its modification timestamp or nested plan, the plan without its item array and review flag, the selected item and its recursively ordered prerequisites. The digest precedes redaction. Scope and revision changes are checked against the current project. A model change also triggers the existing plan review guard.
- `proposedChanges` contains that planning snapshot after filtering. The objective, question, decision, constraints and supplement are separate from model declarations. `semanticContext` includes the feature boundary, source and target technology, current feature declarations with model paths, declared and computed relationships, evidence locators, possible verification consequences and gaps. The relationship graph uses the plan anchors and prerequisites. A declared classification is a statement in the model. Structural reachability cannot prove a functional effect.
- Review the local snapshot before sharing it. Studio filters common sensitive keys, credential patterns and runtime data. Free text and arbitrary extensions can contain information a pattern cannot recognize. Use sanitized inputs and exclude private operational details. A downloaded request is a disclosure of the displayed subset. Project archives and imported responses can contain private material.

### Response

Return a single UTF-8 JSON object with exactly the fields of `expectedResponse`. [The synthetic example](MVP/19/synthetic-response.json) shows every field. Replace instructional placeholders, keep the same version and use type `jframework.solution-design-response`.

- Copy `origin` verbatim. Set `requestSha256` to the 64 lowercase hexadecimal digits displayed beside the request. Hash the exact downloaded file including trailing newline. Reformatting changes the digest. Supply a unique nonblank response ID other than `manual` and set `synthetic` explicitly.
- Provide an interpretation and conclusion. Use `alternatives` with at least one proposal, or `clarification` or `research` with an optionally empty array. Each alternative requires an ID unique within its response, an approach, distinct model element IDs in `modelReferences`, and all comparison arrays shown in the fixture. Use empty arrays for missing details. Supply a rationale with a suggested decision.
- Each finding requires a claim, source strings, an ISO calendar date or null, and limitations. Leave sources empty when unknown. Studio renders findings as unverified. Reference lookup uses the originating declarations. Unknown and ambiguous IDs receive warnings. Reviewers must check scope, relevance, evidence quality and feasibility themselves.
- Studio rejects duplicate keys, unsupported shapes, identity or byte-binding mismatches and duplicate response IDs before changing the workspace. A matching historical response can be retained in its original design. An outdated record requires a new preparation before further decisions. Checksums bind bytes without authenticating the author.

### Planning and portability

Developer proposals, review events and explicit incorporation references are separate from the advisory bytes. Rejections, clarification requests and research requests retain their rationale. Only a current preference can be incorporated. The item's history resolves the link through its stable item ID, design, review, source and alternative. Existing proposal text and status stay intact. Continue semantic work through the existing guarded designers and adoption process. The review does not run verification, change model history or establish implementation approval.

Project format 0.1 adds optional `solutionDesigns`. A record stores request and response filename/digest references into the existing artifact table, manual alternatives, reviews and incorporated review IDs. The request carries the originating scope for historical inspection. Currency is recomputed on open. The reader validates artifact bytes and references, owner identities, contract bindings and review links before replacement. MVP 15–18 inputs can omit the section. Use Studio v0.19.0 for projects containing this extension. Save Project explicitly to keep new work.
