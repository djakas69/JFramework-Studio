import type { ParamMap } from '@angular/router';

export function linkedModelOffset(
  params: ParamMap | undefined,
  revision: number,
  key: 'node' | 'element',
): number | null {
  if (params?.get('revision') !== String(revision)) return null;
  const value = params.get(key);
  if (value === null || !/^\d+$/.test(value)) return null;
  const offset = Number(value);
  return Number.isSafeInteger(offset) ? offset : null;
}
