import { entries, type JsonEntry } from './json-model';

export interface JsonRow extends JsonEntry {
  readonly depth: number;
  readonly parent: JsonRow | null;
  readonly childCount: number;
}

export function* walkModel(entry: JsonEntry): Iterable<JsonRow> {
  const stack: JsonRow[] = [
    { ...entry, depth: 0, parent: null, childCount: entry.node.children?.length ?? 0 },
  ];
  while (stack.length) {
    const row = stack.pop()!;
    yield row;
    const children = Array.from(entries(row.node));
    for (let index = children.length - 1; index >= 0; index--) {
      const child = children[index]!;
      stack.push({
        ...child,
        depth: row.depth + 1,
        parent: row,
        childCount: child.node.children?.length ?? 0,
      });
    }
  }
}

export function locationSegments(row: JsonRow): (string | number)[] {
  const segments: (string | number)[] = [];
  for (let current: JsonRow | null = row; current?.parent; current = current.parent) {
    segments.push(current.key);
  }
  return segments.reverse();
}

export function jsonPath(row: JsonRow): string {
  return (
    '$' +
    locationSegments(row)
      .map((key) => `[${typeof key === 'number' ? key : JSON.stringify(key)}]`)
      .join('')
  );
}

export function jsonPointer(row: JsonRow): string {
  return locationSegments(row)
    .map((segment) => '/' + String(segment).replaceAll('~', '~0').replaceAll('/', '~1'))
    .join('');
}

export function schemaPath(segments: readonly (string | number)[]): string {
  return segments
    .map((segment) =>
      typeof segment === 'number'
        ? '*'
        : segment.replaceAll('~', '~0').replaceAll('/', '~1').replaceAll('*', '~2'),
    )
    .join('/');
}
