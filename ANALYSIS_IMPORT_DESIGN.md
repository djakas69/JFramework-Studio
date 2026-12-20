# Analysis import and Evidence Explorer design

## Browser-only import

`AnalysisStore` owns the current evidence artifact, filename and byte size, original decoded text, checksum, revision, line lookup table, recognized outline and diagnostics. It is separate from the Central Model Store. Technical evidence remains read-only. The loaded JFramework JSON remains the Primary Source of Information for the modeled application.

A dedicated worker reads the local file, decodes UTF-8 with fatal error handling and BOM preservation, calculates SHA-256 through Web Crypto on the original bytes, and builds the line and heading index. The UI shows read, verification and indexing stages. The completed line table is transferred to the browser UI. Cancellation stops the worker and discards late results. A failed replacement retains the previous artifact. A successful replacement or close changes the artifact revision and invalidates derived selections and search results. The browser does not upload, persist or edit the report. Web Crypto requires HTTPS or localhost.

## Original content and navigation

Line numbers are one-based. CRLF counts as one separator. LF and lone CR also terminate a line. Studio retains the EOF line after a trailing separator and retains the BOM at the start of line one. Visible lines omit line separators. **Copy selected evidence** slices the exact original text from the start of the first selected line through the original separator of the last selected line, if present. Selection at EOF can include an empty trailing line. Imported text is rendered only as text bindings.

The line index stores a UTF-16 character offset per line in a `Uint32Array`. The Evidence and Raw Analysis views show at most 120 lines per window, with explicit line jumps and previous/next navigation. Each window scrolls horizontally and vertically. Literal search checks the first match per line with selectable case sensitivity. Searching yields between work batches and stops after detecting an additional match beyond the 300 displayed results. The UI indicates when results were truncated. Selecting a result jumps to its original line and shows the matching text in context.

The structured clipboard locator uses this shape with one-based inclusive line numbers:

```json
{
  "filename": "synthetic.txt",
  "sha256": "<64 hexadecimal characters>",
  "startLine": 2,
  "endLine": 4
}
```

## Baseline and model links

The overview reads the model's declared `metadata.baseline` and displays filename and checksum comparisons independently. Only the exact declared SHA-256 match establishes which artifact is open. Loading a report does not change model metadata or establish the correctness of its evidence.

Model Explorer exposes explicit objects with `artifact` and `lines` declarations inside the displayed model subtree. This matches the supplied model's baseline alias and inclusive numeric pairs. Studio resolves the alias or declared filename through the baseline and offers direct navigation after checksum verification and range validation. Incompatible, malformed, unverified and out-of-range locators display their status with no automatic jump. Each link carries the artifact revision and line numbers. Studio does not infer a link from matching names or report text.

## Performance and limits

The supplied 31,487,647-byte artifact indexes 760,680 lines. Its line offset array occupies 3,042,720 bytes. The browser retains the full decoded text, line offsets and recognized headings while the report is open. Source bytes and transient indexing storage are also needed during import. A replacement can overlap in memory with the currently open report while the worker runs. Closing releases the app's reference to the artifact. Browser memory availability remains the practical size limit.

The Chrome acceptance run records import time from file selection to overview rendering and search time from submission to results rendering. These observations apply to the supplied report on the local Windows workspace. They do not establish a general throughput or maximum supported size. See [Implementation report](IMPLEMENTATION_REPORT.md) for measured timings and [Analysis result format](ANALYSIS_RESULT_FORMAT.md) for heading recognition limits.
