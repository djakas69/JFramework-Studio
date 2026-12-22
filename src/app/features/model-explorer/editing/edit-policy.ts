import type { ModelElement } from '../../../core/model/element-index';
import { rawValue, type LoadedModel } from '../../../core/model/json-model';
import { jsonPath, type JsonRow } from '../../../core/model/model-location';

export function protectedKey(key: string | number): boolean {
  return (
    typeof key === 'string' &&
    /^(legacyModel|metadata|traceability|origin|source|artifact|originalId|sha256|sourceRevision|analyzerRevision|governingDecision)$|evidence|provenance|lineage|checksum/i.test(
      key,
    )
  );
}

export function protectedLocation(row: JsonRow): boolean {
  for (let item: JsonRow | null = row; item; item = item.parent) {
    if (item.parent && protectedKey(item.key)) return true;
    if (
      item.parent?.key === 'developerIntent' &&
      item.parent.parent?.parent === null &&
      (item.key === 'decisions' || item.key === 'scopeChangeProposals')
    )
      return true;
  }
  return false;
}

export function eligibleElement(element: ModelElement, row: JsonRow): boolean {
  return (
    element.context === 'current' &&
    element.identityProperty === 'id' &&
    !!row.parent &&
    !protectedLocation(row) &&
    !row.node.children?.some((property) => property.children?.[0]?.value === 'originalId')
  );
}

export function scalarProperties(
  model: LoadedModel,
  rows: ReadonlyMap<number, JsonRow>,
  element: ModelElement,
) {
  const owner = rows.get(element.node.offset);
  if (!owner || !eligibleElement(element, owner)) return [];
  return (owner.node.children ?? []).flatMap((property) => {
    const node = property.children?.[1];
    const row = node && rows.get(node.offset);
    if (
      !row ||
      row.node.type === 'array' ||
      row.node.type === 'object' ||
      protectedKey(row.key) ||
      /^(id|modelVersion|status|targetStatus|targetProtocolStatus)$|approval|approved/i.test(
        String(row.key),
      )
    )
      return [];
    return [
      {
        offset: row.node.offset,
        key: row.key,
        path: jsonPath(row),
        before: rawValue(model, row.node),
        type: row.node.type,
      },
    ];
  });
}
