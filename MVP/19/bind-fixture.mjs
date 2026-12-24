// Bind the synthetic example to one unmodified local request. Never overwrite an export.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const [, , request, output] = process.argv;
if (!request || !output)
  throw Error('Usage: node MVP/19/bind-fixture.mjs request.json response.json');
const bytes = await readFile(request);
const data = JSON.parse(bytes);
const fixture = JSON.parse(await readFile(new URL('./synthetic-response.json', import.meta.url)));
if (
  data.expectedResponse?.type !== fixture.type ||
  data.version !== fixture.version ||
  !data.origin?.requestId
)
  throw Error('Expected a Solution Designer request.');
fixture.origin = data.origin;
fixture.requestSha256 = createHash('sha256').update(bytes).digest('hex');
await writeFile(output, JSON.stringify(fixture, null, 2) + '\n', { flag: 'wx' });
