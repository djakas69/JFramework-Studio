import { expect, it } from 'vitest';
import { filterSpecification } from './filter';
import { safe } from '../solution-design/context';

const publicDocs = [
  'https://www.postgresql.org/docs/19/sql-commit.html',
  'https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html',
  'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
];
it('keeps standalone database, architecture and logging references as unverified sources', () => {
  const data = {
    unverifiedFindings: publicDocs.map((s) => ({ sources: [s], status: 'Unverified' })),
  };
  expect(filterSpecification(data)).toEqual(data);
  expect(safe(data)).not.toEqual(data);
});
it('keeps negative password and token retention assertions in correction history', () => {
  const records = ['enabled', 'disabled'].map((state) => ({
    description: 'Check that the password is not persisted.',
    note:
      'Extend the scenario to verify that the\nauthentication token is not persisted when Remember Login is ' +
      state +
      '.',
  }));
  expect(filterSpecification(records)).toEqual(records);
});
it('only admits exact standalone documentation locations without extra data', () => {
  const urls = publicDocs.flatMap((url) => [
    url + '?token=hidden',
    url + '#hidden',
    url.replace('https://', 'https://user:hidden@'),
    url.replace('https://', 'http://'),
    url.replace('.html', '%2Fhidden.html'),
    url.replace('.org/', '.org.private/').replace('.com/', '.com.private/'),
    url + '/hidden',
    url + ' hidden',
  ]);
  const result = filterSpecification({ sources: urls, description: publicDocs[0] });
  expect(JSON.stringify(result)).not.toContain('http');
  expect(JSON.stringify(result)).not.toContain('hidden');
});
it('keeps filtering credentials and runtime data next to policy statements', () => {
  for (const bad of [
    'password=hidden',
    'token is hidden',
    'pwd: hidden',
    'Bearer hidden',
    'Basic hidden',
    'private key: hidden',
    'endpoint=hidden',
    'client_secret=hidden',
    '10.20.30.40:8080',
    'https://internal.example/path',
    'wss://service.private',
    'server=hidden',
    'api-key: hidden',
    '-----BEGIN PRIVATE KEY-----',
    '[fd00::1]',
    'host.private.local',
    'postgresql://dev:hidden@db',
    'ghp_1234567890abcdef',
  ]) {
    const value = 'The token is not persisted. ' + bad;
    expect(filterSpecification(value), bad).toBe('[redacted]');
  }
});
it('omits sensitive key data at any nesting depth and blocks runtime addresses', () => {
  const data = {
    id: 'RULE',
    rows: [
      {
        privateEndpoint: 'inside',
        password: 'hidden',
        client_secret: 'private',
        token: '1234',
        apiKey: 'key',
        runtimeValues: { host: 'example' },
        note: 'Never log passwords.',
      },
    ],
  };
  expect(filterSpecification(data)).toEqual({
    id: 'RULE',
    rows: [{ note: 'Never log passwords.' }],
  });
});
it('keeps legitimate guidance on other lines without disclosing assignments', () => {
  const field =
    'Authentication token is not persisted during sign-in.\nAccess token=hidden\nConfirm that no password is stored.';
  expect(filterSpecification(field)).toBe(
    'Authentication token is not persisted during sign-in.\n[redacted]\nConfirm that no password is stored.',
  );
});
