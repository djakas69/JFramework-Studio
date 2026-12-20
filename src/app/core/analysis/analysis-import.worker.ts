/// <reference lib="webworker" />

import { inspectAnalysis, type AnalysisWorkerMessage } from './analysis-import';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.addEventListener('message', async ({ data: file }: MessageEvent<File>) => {
  const send = (message: AnalysisWorkerMessage) => worker.postMessage(message);
  try {
    send({ phase: 'Reading bytes' });
    const bytes = await file.arrayBuffer();
    const document = await inspectAnalysis(
      { name: file.name, size: file.size, lastModified: file.lastModified },
      bytes,
      (phase) => send({ phase }),
    );
    worker.postMessage({ document } satisfies AnalysisWorkerMessage, [
      document.lineStarts.buffer as ArrayBuffer,
    ]);
  } catch (error) {
    send({
      error: error instanceof Error ? error.message : 'The analysis file could not be imported.',
    });
  }
});
