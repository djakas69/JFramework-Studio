import { checksum, isObject } from '../ai-workspace/artifact-json';
import { sha256 } from '../sha256';

interface EncodedArtifact {
  readonly sha256: string;
  readonly byteSize: number;
  readonly base64: string;
}

function base64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const chunkSize = 24 * 1024;
  for (let start = 0; start < bytes.length; start += chunkSize) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(start, start + chunkSize))));
  }
  return chunks.join('');
}

export class ProjectArtifactWriter {
  private readonly table = new Map<string, EncodedArtifact>();

  async add(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const digest = await sha256(bytes);
    if (!this.table.has(digest))
      this.table.set(digest, { sha256: digest, byteSize: bytes.byteLength, base64: base64(bytes) });
    return digest;
  }

  entries(): readonly EncodedArtifact[] {
    return [...this.table.values()];
  }
}

export class ProjectArtifactReader {
  private readonly used = new Set<string>();

  private constructor(private readonly table: ReadonlyMap<string, Uint8Array<ArrayBuffer>>) {}

  static async validate(raw: unknown): Promise<ProjectArtifactReader> {
    if (!Array.isArray(raw)) throw new Error('The project artifact table is missing.');
    const table = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const entry of raw) {
      if (
        !isObject(entry) ||
        Object.keys(entry).length !== 3 ||
        !checksum(entry['sha256']) ||
        !Number.isSafeInteger(entry['byteSize']) ||
        typeof entry['base64'] !== 'string' ||
        table.has(entry['sha256'])
      )
        throw new Error('An artifact has an invalid or duplicate identity.');
      const digest = entry['sha256'];
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = Uint8Array.from(atob(entry['base64']), (char) => char.charCodeAt(0));
      } catch {
        throw new Error(`Artifact ${digest} has invalid Base64 bytes.`);
      }
      if (
        bytes.byteLength !== entry['byteSize'] ||
        (await sha256(bytes)) !== digest ||
        base64(bytes) !== entry['base64']
      )
        throw new Error(`Artifact ${digest} failed byte count, SHA-256 or Base64 validation.`);
      table.set(digest, bytes);
    }
    return new ProjectArtifactReader(table);
  }

  get(digest: unknown): Uint8Array<ArrayBuffer> {
    if (typeof digest !== 'string' || !this.table.has(digest))
      throw new Error('A required project artifact is missing or has an invalid reference.');
    this.used.add(digest);
    return this.table.get(digest)!;
  }

  checkAllReferenced(): void {
    if (this.used.size !== this.table.size)
      throw new Error('The project contains unreferenced artifacts.');
  }
}
