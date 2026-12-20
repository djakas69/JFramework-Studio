import { lineText, type AnalysisDocument } from './analysis-document';

export const searchLimit = 300;
export interface AnalysisHit {
  readonly line: number;
  readonly offset: number;
  readonly length: number;
}

export async function searchAnalysis(
  document: AnalysisDocument,
  query: string,
  caseSensitive: boolean,
  cancelled: () => boolean = () => false,
): Promise<{ hits: AnalysisHit[]; truncated: boolean } | null> {
  const hits: AnalysisHit[] = [];
  if (!query) return { hits, truncated: false };
  const literal = Array.from(query, (character) =>
    '^$\\.*+?()[]{}|'.includes(character) ? '\\' + character : character,
  ).join('');
  const expression = new RegExp(literal, caseSensitive ? 'u' : 'iu');
  let started = performance.now();

  for (let line = 1; line <= document.lineStarts.length; line++) {
    if ((line & 2047) === 0 && performance.now() - started >= 8) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (cancelled()) return null;
      started = performance.now();
    }
    const match = expression.exec(lineText(document.text, document.lineStarts, line));
    if (!match) continue;
    if (hits.length === searchLimit) return { hits, truncated: true };
    hits.push({ line, offset: match.index, length: match[0].length });
  }

  return cancelled() ? null : { hits, truncated: false };
}
