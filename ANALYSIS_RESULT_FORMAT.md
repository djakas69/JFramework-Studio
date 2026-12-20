# Analysis result format

The supplied analyzer report is 31,487,647 bytes. It is UTF-8 with a leading BOM and contains 760,563 CRLF, 114 LF and 2 CR line separators. The line index contains 760,680 addressable lines, including a final empty line after the last separator. The artifact includes compilation and symbol metadata, XAML analysis, member declarations, flow analysis and verbatim method source blocks.

## Structural recognition

The outline uses literal heading prefixes, indentation in spaces and the enclosing recognized sections. It recognizes the observed Roslyn text shape from an unindented `Solution:` heading and `Projects:` followed by one or more `Project:` headings. Within each project it recognizes namespaces at indentation 2 and class, struct, interface, enum and delegate headings at indentation 4. A project can contain type headings without a namespace. These types remain direct children of the project.

Member headings appear at indentation 6 within a type. Member detail headings include call summaries and control and data flow at indentation 8 and method extraction at indentation 10. A method extraction may contain `--- SOURCE BEGIN ---` and `--- SOURCE END ---` at indentation 12. Studio treats intervening lines as original evidence and skips heading recognition inside the block. The recognized extraction closes at the end marker. Other headings end before the next recognized peer or ancestor, or at the end of the report.

The outline also picks up the observed project document, XAML, metadata, referenced-assembly and diagnostic groups where their exact heading forms are supported. The parser does not count symbol references, external assemblies or metadata references as project-to-project references. The reference report has no supported project reference declaration, so the overview omits that metric.

## Metrics

| Metric | Counted occurrence |
| --- | --- |
| Solutions and projects | Recognized `Solution:` and `Project:` headings |
| Namespaces and types | Recognized namespace headings and the five supported type declaration headings |
| Methods, properties, fields and events | Exact member heading at indentation 6 inside a type. Constructors are shown separately |
| Method calls | `Calls method:` summaries at indentation 8 under a recognized member. Nested operation details and target-method records do not add to this count |
| Control flow and data flow | `Control Flow Graph:` and `Data Flow Analysis:` headings at indentation 8 under a recognized member |
| Extracted method source | `Method Source Extraction:` headings at indentation 10. Each occurrence counts as a section regardless of source availability |
| Other displayed groups | Occurrences of each supported XAML, document, metadata, assembly or diagnostic heading |

Counts describe occurrences in the text. Repeated headings remain separate. Parameter records, low-level operations, diagnostics and other unsupported content stay available in Raw Analysis and search. A TXT artifact without the supported solution and project shape opens as unclassified original text.

## Future output format

An analyzer interchange format should declare its schema version and encoding, stable record IDs and explicit section boundaries, and source reference coordinates with a stated origin and interval convention. Typed project edges, unique member IDs, separate evidence blobs and structured diagnostics would make recognition independent of indentation and display wording. A streaming format can support interval lookup and incremental import of large reports.
