import { lineText, type AnalysisSection } from './analysis-document';

const typeNames = new Set(['Class', 'Struct', 'Interface', 'Enum', 'Delegate']);
const memberKinds = new Map([
  ['Method', 'Method'],
  ['Constructor', 'Constructor'],
  ['Property', 'Property'],
  ['Field', 'Field'],
  ['Event', 'Event'],
]);
const projectGroups = new Set([
  'Additional project files',
  'XAML file',
  'Metadata references',
  'Additional documents',
  'Analyzer config documents',
  'Referenced assemblies',
  'Compilation diagnostics',
]);

export function recognizeAnalysis(text: string, lineStarts: Uint32Array) {
  const sections: AnalysisSection[] = [];
  const diagnostics: string[] = [];
  let solution: number | null = null;
  let project: number | null = null;
  let space: number | null = null;
  let type: number | null = null;
  let member: number | null = null;
  let projectGroup: number | null = null;
  let detail: number | null = null;
  let inSource = false;
  let sawProjectsHeading = false;
  let projects = 0;
  let ambiguousSourceBoundary = false;
  const stack: number[] = [];
  const count = lineStarts.length;

  function add(kind: string, heading: string, line: number, parent: number | null): number {
    while (stack.length && stack.at(-1) !== parent) {
      const current = stack.pop()!;
      sections[current] = { ...sections[current]!, end: line - 1 };
    }
    const index = sections.length;
    const depth = parent === null ? 0 : sections[parent]!.depth + 1;
    sections.push({ kind, heading, start: line, end: count, parent, depth });
    stack.push(index);
    return index;
  }

  for (let line = 1; line <= count; line++) {
    const original = lineText(text, lineStarts, line);
    const heading = line === 1 ? original.replace(/^\uFEFF/, '') : original;
    if (inSource) {
      if (/^ {12}--- SOURCE END ---\s*$/.test(heading)) {
        inSource = false;
        const source = stack.pop()!;
        sections[source] = { ...sections[source]!, end: line };
        detail = null;
      }
      continue;
    }
    const match = /^( *)([A-Za-z][A-Za-z ()-]{0,40}):/.exec(heading);
    if (!match) {
      if (
        /^ {12}--- SOURCE BEGIN ---\s*$/.test(heading) &&
        detail !== null &&
        sections[detail]?.kind === 'Method source extraction'
      )
        inSource = true;
      else if (/^ {12}--- SOURCE (?:BEGIN|END) ---\s*$/.test(heading))
        ambiguousSourceBoundary = true;
      continue;
    }
    const indent = match[1]!.length;
    const label = match[2]!;
    if (indent === 0 && label === 'Solution') {
      solution = add('Solution', heading, line, null);
      project = space = type = member = projectGroup = detail = null;
      sawProjectsHeading = false;
    } else if (indent === 0 && label === 'Projects' && solution !== null) {
      sawProjectsHeading = true;
    } else if (indent === 0 && label === 'Project' && solution !== null && sawProjectsHeading) {
      project = add('Project', heading, line, solution);
      projects++;
      space = type = member = projectGroup = detail = null;
    } else if (project !== null && indent === 2) {
      if (label === 'Namespace') {
        space = add('Namespace', heading, line, project);
        type = member = projectGroup = detail = null;
      } else if (projectGroups.has(label)) {
        projectGroup = add(label, heading, line, project);
        space = type = member = detail = null;
      }
    } else if (
      project !== null &&
      indent === 4 &&
      typeNames.has(label) &&
      (space !== null ||
        projectGroup === null ||
        sections[projectGroup]?.kind === 'Analyzer config documents')
    ) {
      // Some projects emit global-namespace types without a Namespace heading.
      type = add('Type', heading, line, space ?? project);
      projectGroup = null;
      member = detail = null;
    } else if (type !== null && indent === 6 && memberKinds.has(label)) {
      member = add(memberKinds.get(label)!, heading, line, type);
      detail = null;
    } else if (
      member !== null &&
      indent === 8 &&
      (label === 'Control Flow Graph' || label === 'Data Flow Analysis')
    ) {
      detail = add(label, heading, line, member);
    } else if (member !== null && indent === 10 && label === 'Method Source Extraction') {
      detail = add('Method source extraction', heading, line, member);
    } else if (member !== null && indent === 8 && label === 'Calls method') {
      // The report emits call summaries as peer declarations of the member's detail sections.
      detail = add('Method call', heading, line, member);
    } else if (
      projectGroup !== null &&
      sections[projectGroup]?.kind === 'XAML file' &&
      indent === 4 &&
      /^XAML /.test(label)
    ) {
      add(label, heading, line, projectGroup);
    }
  }

  if (inSource || ambiguousSourceBoundary)
    diagnostics.push(
      'A source extraction marker was not paired as expected. Check its original lines.',
    );
  if (!projects)
    diagnostics.push(
      'The Roslyn solution and project structure was not recognized. All text is available in Evidence and Raw Analysis.',
    );
  else
    diagnostics.push(
      'The outline covers recognized headings. Additional declarations and unclassified content remain in the original text.',
    );
  return {
    sections: projects ? sections : [],
    format: projects ? 'roslyn-text' : 'unclassified',
    diagnostics,
  } as const;
}
