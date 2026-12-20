# Evidence Package Builder design

## Capture and artifact identity

Analysis Explorer can capture the complete range of a recognized heading, a single search result line, or a manually selected range. A structural capture uses the existing report outline, including members, flow sections, source extractions and XAML. The store records a locator and developer metadata. Original evidence remains in the Central Analysis Store. The builder derives previews from its indexed line offsets.

Each selection receives the next `E-NNN` ID. ID assignment does not depend on range or label, and removing a selection does not reuse its ID. The existing recognized heading supplies its label and category for a complete matched section. A partial selection uses its line coordinates as the default label. The optional symbol value comes from an unambiguous `Symbol ID:` in the selected member's direct metadata prefix and within the selected lines. Studio does not infer one from a signature, call target or adjacent symbol. Selection labels and reasons can be edited in the package.

The first selection binds the draft to one report identity. Compatibility requires the same original SHA-256, byte size and indexed line count. The captured filenames remain in the locators even if the same bytes are reopened under another filename. A mismatched or closed artifact leaves the selections visible and disables content retrieval and export. Reopening the exact artifact makes those locators available again. Removing the last selection releases the binding. The package does not combine unrelated artifacts.

## Overlap and metrics

Ranges sort by ascending start line, descending end line and selection ID. Identical ranges, containment and partial overlaps are reported independently. Overlap details show the first 200 pairs. Counts are calculated across every selection. The export unions overlapping or adjacent ranges and assigns source-ordered block IDs. It maps each original selection interval to its corresponding block, including its relative line coordinates.

- **Total selected ranges** counts selection records.
- **Total selected line occurrences** adds inclusive lengths, including repeats.
- **Unique selected lines** counts the union.
- **Overlapping lines** counts distinct lines covered by at least two selections. Duplicate occurrences are the difference between total occurrences and unique lines.
- **Estimated package size** uses UTF-16 content lengths, UTF-8 manifest bytes and a per-block allowance. This estimate does not include exact JSON escaping or multibyte content. Preparing the preview shows the actual UTF-8 download size.

## Validation and developer review

Validation checks required feature metadata, at least one selection, evidence ID uniqueness, a label and developer reason for each selection, bound artifact compatibility, valid inclusive ranges and available text. Duplicate and overlapping selections are warnings. The original selections and reasons remain present. Validation makes no claim about semantic relevance or completeness.

Preparing a preview builds the prospective JSON locally and measures its UTF-8 size. The inspectable preview shows the exact exported metadata, locators, validation summary and mappings, with each original content block available through an 80-line viewer. It warns that source snippets or other technical details may be sensitive, and displays a size warning at 5 MiB. Approval applies to the prepared draft and active Analysis Store revision. Draft edits and successful report replacement or close invalidate approval. Export regenerates the same deterministic document and downloads it through a local Blob URL. There is no upload or persistence.

## Performance and limits

The scope and locators are the only package data kept in session memory. Coverage planning operates on intervals. Preview UI renders up to 80 original lines at a time, and selection and overlap lists are bounded initially. Preview generation and export temporarily materialize the selected text and encoded JSON, with memory use proportional to the selected union. Very large selections depend on browser memory. Measured local generation results are in the [implementation report](IMPLEMENTATION_REPORT.md).

For a later interpretation iteration, add an explicit selection to the open draft and record why the evidence answers a question or fills a gap. Existing IDs and coordinates remain available for citation after the new review. The feature description, developer notes and open questions stay separate from the verbatim report text.
