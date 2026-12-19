import { entries, textValue, type JsonNode } from './json-model';

export function readableStatus(status: string): string {
  const words = status
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function readableFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  let unit = 0;
  let value = bytes / 1024;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString('en', { maximumFractionDigits: 1 })} ${units[unit]}`;
}

export function technologyLabels(node: JsonNode) {
  return Array.from(entries(node)).flatMap(({ key, node: property }) => {
    const value = textValue(property);
    return value !== undefined && (key === 'frontend' || key === 'backend')
      ? [{ label: key === 'frontend' ? 'Frontend' : 'Backend', value, offset: property.offset }]
      : [];
  });
}
