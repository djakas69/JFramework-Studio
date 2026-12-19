import { describe, expect, it } from 'vitest';
import { inspectModel } from '../../core/model/model-import';
import { jsonPath, walkModel } from '../../core/model/model-location';
import { modelStatistics, searchModel } from './model-inspection';

const text = `{
  "architectureModel": [{"id":"S-1","name":"Example","status":"ready"}, {"originalId":"S-2","status":"ready"}],
  "other.key": {"notes":["Mixed CASE", null], "status":" draft "},
  "status": "ready"
}`;
const result = inspectModel({ name: 'synthetic.json', size: text.length, lastModified: 0 }, text);
if (!('model' in result)) throw new Error('Synthetic fixture should parse');
const { model } = result;

describe('Model inspection', () => {
  const rows = Array.from(walkModel({ key: '$', node: model.root }));

  it('generates object and array nodes from JSON with unambiguous property paths', () => {
    expect(rows.map(jsonPath)).toEqual([
      '$',
      '$["architectureModel"]',
      '$["architectureModel"][0]',
      '$["architectureModel"][0]["id"]',
      '$["architectureModel"][0]["name"]',
      '$["architectureModel"][0]["status"]',
      '$["architectureModel"][1]',
      '$["architectureModel"][1]["originalId"]',
      '$["architectureModel"][1]["status"]',
      '$["other.key"]',
      '$["other.key"]["notes"]',
      '$["other.key"]["notes"][0]',
      '$["other.key"]["notes"][1]',
      '$["other.key"]["status"]',
      '$["status"]',
    ]);
  });

  it.each([
    ['other.KEY', '$["other.key"]'],
    ['s-1', '$["architectureModel"][0]["id"]'],
    ['Example', '$["architectureModel"][0]["name"]'],
    ['  mixed case  ', '$["other.key"]["notes"][0]'],
  ])('finds %s and keeps the ancestor context', (query, expected) => {
    const { matches, context } = searchModel(model, rows, query);
    expect(Array.from(matches, jsonPath)).toEqual([expected]);
    expect(context.has(rows[0]!)).toBe(true);
    expect(Array.from(context, jsonPath)).toContain(expected);
  });

  it('counts explicit structures and literal statuses', () => {
    const stats = modelStatistics(model);
    expect({
      objects: stats.objects,
      arrays: stats.arrays,
      identifiable: stats.identifiable,
    }).toEqual({ objects: 4, arrays: 2, identifiable: 2 });
    expect(stats.sections.map(({ key, count }) => [key, count])).toEqual([
      ['architectureModel', 8],
      ['other.key', 5],
      ['status', 1],
    ]);
    expect(stats.statuses).toEqual([
      { label: 'ready', count: 3 },
      { label: ' draft ', count: 1 },
    ]);
  });
});
