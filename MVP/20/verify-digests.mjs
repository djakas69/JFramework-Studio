// Usage: node MVP/20/verify-digests.mjs export.json [matching-project.json]
// Verification is offline. Inputs are read as bytes and are never rewritten.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [, , file, workspace] = process.argv;
if (!file)
  throw Error(
    'Provide an implementation specification export and optionally its originating snapshot.',
  );
const hash = (data) => createHash('sha256').update(data).digest('hex');
const bytes = readFileSync(file);
const e = JSON.parse(bytes.toString('utf8'));
const content = e.specification;
assert.equal(e.formatVersion, '0.1');
assert.equal(e.type, 'jframework.implementation-specification');
function match(label, actual, expected) {
  assert.equal(
    actual,
    expected,
    label + ' mismatch: calculated ' + actual + ', recorded ' + expected,
  );
  console.log(label + ' verified: ' + actual);
}
const scope = content.scope;
match('scopeSha256', hash(JSON.stringify(scope)), e.scopeSha256);
assert.equal(content.binding.scopeSha256, e.scopeSha256);
const body = { id: e.specificationId, version: e.version, content };
match('specificationSha256', hash(JSON.stringify(body, null, 2) + '\n'), e.specificationSha256);
if (e.review) assert.equal(e.review.sha256, e.specificationSha256);
if (e.purpose === 'authorized') assert.equal(e.authorization.sha256, e.specificationSha256);
else assert.equal(e.authorization, null);

function planningFor(pkg) {
  const business = pkg?.planning?.requests.find((b) => b.id === scope.requestId);
  const plan = business?.plan;
  const items = plan?.items.filter((i) => scope.items.includes(i.id)) ?? [];
  assert.equal(items.length, scope.items.length, 'Missing planning context');
  if (scope.requestId) assert.ok(business && plan, 'Missing request or plan');
  const closure = new Map();
  for (const start of items) {
    const visited = new Set([start.id]);
    function visit(parent) {
      for (const id of parent.dependencies) {
        if (visited.has(id)) continue;
        visited.add(id);
        const child = plan.items.find((i) => i.id === id);
        assert.ok(child, 'Unknown dependency');
        closure.set(id, child);
        visit(child);
      }
    }
    visit(start);
  }
  const dependencies = [...closure.values()].filter((i) => !items.includes(i));
  const included = [...items, ...dependencies];
  const neighbouring =
    plan?.items.filter(
      (i) =>
        !included.includes(i) &&
        (i.dependencies.some((dep) => included.some((v) => v.id === dep)) ||
          (i.target &&
            plan.selected.some(
              (link) => link.id === i.target.id && link.category === i.target.category,
            )) ||
          i.operation === 'Review verification scenario'),
    ) ?? [];
  const solutions = [];
  for (const d of pkg?.solutionDesigns ?? []) {
    const origin = JSON.parse(
      artifact(d.request.sha256)
        .toString('utf8')
        .replace(/^\uFEFF/, ''),
    ).origin;
    if (origin.planId !== plan?.id || !included.some((i) => i.id === origin.itemId)) continue;
    solutions.push({
      origin,
      request: d.request.sha256,
      responses: d.responses.map((a) => a.sha256),
      manual: d.manual,
      reviews: d.reviews,
      incorporated: d.incorporated,
    });
  }
  return {
    neighbouring,
    business: business ? { ...business, plan: undefined } : null,
    plan: plan ? { ...plan, items } : null,
    dependencies,
    solutions,
  };
}
const table = new Map();
function artifact(key) {
  assert.ok(table.has(key), 'Missing referenced bytes');
  return table.get(key);
}
const pkg = workspace ? JSON.parse(readFileSync(workspace, 'utf8').replace(/^\uFEFF/, '')) : null;
if (pkg) {
  assert.equal(pkg.project.id, content.projectId);
  for (const a of pkg.artifacts) {
    const b = Buffer.from(a.base64, 'base64');
    assert.equal(a.byteSize, b.length);
    assert.equal(a.base64, b.toString('base64'));
    assert.equal(a.sha256, hash(b));
    assert.ok(!table.has(a.sha256));
    table.set(a.sha256, b);
  }
  console.log(table.size + ' project artifacts verified');
  const ref = pkg.implementationSpecifications?.find((r) => {
    const record = JSON.parse(artifact(r.record));
    return record.id === body.id && record.version === body.version;
  });
  if (ref) {
    const record = JSON.parse(artifact(ref.record));
    assert.equal(record.sha256, e.specificationSha256);
    const receipt = record.exports.find((f) => f.sha256 === hash(bytes));
    assert.ok(
      receipt && receipt.purpose === e.purpose && ref.files.includes(receipt.sha256),
      'No matching receipt for these file bytes',
    );
    assert.deepEqual(bytes, artifact(receipt.sha256));
    match('Export artifact SHA-256', hash(bytes), receipt.sha256);
  } else console.log('No edition in this project. Export SHA-256 calculated only:', hash(bytes));
} else console.log('No project receipt. Export SHA-256 calculated only:', hash(bytes));
if (pkg || !scope.requestId)
  match('planningSha256', hash(JSON.stringify(planningFor(pkg))), content.planningSha256);
else console.log('Planning digest needs the original planning snapshot.');
