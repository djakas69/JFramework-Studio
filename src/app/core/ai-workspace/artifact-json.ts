import { visit } from 'jsonc-parser';
import { sha256 } from '../sha256';

export type JsonObject = Record<string, unknown>;

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const nonblank = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim();
export const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const checksum = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const strings = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export function parseArtifactJson(text: string, label: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`The ${label} is not valid JSON.`);
  }
  const keys: Set<string>[] = [];
  visit(text, {
    onObjectBegin: () => {
      keys.push(new Set());
    },
    onObjectEnd: () => {
      keys.pop();
    },
    onObjectProperty: (name) => {
      const current = keys.at(-1)!;
      if (current.has(name))
        throw new Error(`The ${label} has a duplicate JSON property: ${name}.`);
      current.add(name);
    },
  });
  return parsed;
}

export function freezeJson(root: JsonObject): void {
  const pending: object[] = [root];
  while (pending.length) {
    const node = pending.pop()!;
    for (const value of Object.values(node)) {
      if (typeof value === 'number' && !Number.isFinite(value))
        throw new Error('The input contains a JSON number outside the supported numeric range.');
      if (value !== null && typeof value === 'object' && !Object.isFrozen(value))
        pending.push(value);
    }
    Object.freeze(node);
  }
}

export interface JsonArtifact {
  readonly filename: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly blob: Blob;
  readonly text: string;
  readonly data: Readonly<JsonObject>;
}

export async function readJsonArtifact(
  blob: Blob,
  filename: string,
  label: string,
): Promise<JsonArtifact> {
  const bytes = await blob.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`The ${label} must be valid UTF-8.`);
  }
  const data = parseArtifactJson(text, label);
  if (!isObject(data)) throw new Error(`The ${label} must have a JSON object at the root.`);
  freezeJson(data);
  return Object.freeze({
    filename,
    byteSize: bytes.byteLength,
    sha256: await sha256(bytes),
    blob,
    text,
    data,
  });
}
