import { lineIndex, type AnalysisDocument, type AnalysisFile } from './analysis-document';
import { recognizeAnalysis } from './analysis-format';
import { sha256 } from '../sha256';

export type ImportPhase =
  'Reading bytes' | 'Checking UTF-8 and SHA-256' | 'Indexing lines and report sections';

export async function inspectAnalysis(
  file: AnalysisFile,
  bytes: ArrayBuffer,
  progress: (phase: ImportPhase) => void = () => {},
): Promise<AnalysisDocument> {
  progress('Checking UTF-8 and SHA-256');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('The file is not valid UTF-8. Choose a UTF-8 TXT report.');
  }
  if (!text.trim()) throw new Error('The analysis file contains no text.');
  const checksum = await sha256(bytes);

  progress('Indexing lines and report sections');
  const lineStarts = lineIndex(text);
  return { file, text, sha256: checksum, lineStarts, ...recognizeAnalysis(text, lineStarts) };
}

export type AnalysisWorkerMessage =
  | { readonly phase: ImportPhase }
  | { readonly document: AnalysisDocument }
  | { readonly error: string };
