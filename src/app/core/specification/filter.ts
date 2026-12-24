import { safe } from '../solution-design/context';

const publicSources = new Set([
  'https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html',
  'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
]);

// Only a standalone reference in an evidence source list qualifies. No URL
// normalization: a port, userinfo, query, fragment or encoded suffix disqualifies it.
function publicDocument(text: string) {
  return (
    publicSources.has(text) ||
    /^https:\/\/www\.postgresql\.org\/docs\/(?:[1-9]\d?|current)\/sql-commit\.html$/.test(text)
  );
}

function lineForExport(line: string) {
  // A negative retention policy is not a value assignment. Mask only the
  // negated predicate for detection, then scan the rest of the original line.
  const scan = line.replace(
    /\b(?:password|token) is not (?:persisted|stored|logged|recorded)(?=[.,;]|$| (?:when|by|if|during|in|to) )/gi,
    'policy',
  );
  const checked = scan.replace(
    /\bno (?:password|token) is (?:persisted|stored|logged|recorded)(?=[.,;]|$)/gi,
    'policy',
  );
  if (safe(checked) !== checked) return '[redacted]';
  const suspiciousAssignment =
    /\b(?:(?:[a-z][a-z0-9._+-]*):\/\/|(?:secret|token|key|password|credential|connectionstring|sensitive|runtime|dsn|privatekey)[_. -]?(?:code|text|value|data|uri|url|endpoint)?["']?\s*[:=]|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|auth[_ -]?token|x-api-key|x-amz-signature|passphrase|signature|session[_ -]?id|sensitive[_ -]?value|runtime[_ -]?value|private[_ -]?endpoint|private[_ -]?key|runtime[_ -]?secret|host|endpoint|dsn|server|user(?:name)?)["']?\s*[:=]/i;
  const privateLocation =
    /\b(?:redis|amqp|ftp|sftp|ws|wss|file|ldap|ssh):|(?:^|[\s(])\/\/[\w.-]+|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[\w.-]+\.(?:internal|lan|local|corp|intranet)\b|\blocalhost\b|\[[0-9a-f:]*:[0-9a-f:]+\]/i;
  const secretProse =
    /\b(?:[a-z0-9_-]*key|token|password|secret|credential)\s+(?:value\s+)?(?:is|equals)\s+|\b(?:sk-|ghp_|gho_|github_pat_|AKIA)[\w-]{10,}/i;
  if ([suspiciousAssignment, privateLocation, secretProse].some((pattern) => pattern.test(checked)))
    return '[redacted]';
  return line;
}

export function filterSpecification(value: unknown, field = ''): unknown {
  if (Array.isArray(value)) return value.map((v) => filterSpecification(v, field));
  if (value && typeof value === 'object') {
    const rows = Object.entries(value).filter(([key]) => {
      const normalized = key.replace(/[^a-z]/gi, '');
      return (
        !/^(?:passphrase|pwd|auth|bearer|dsn|endpoint|runtime|environment|signature|privateendpoint|databaseurl|sensitivevalues?|session|accesskey|username|runtimevalues?|runtimedata|secretvalues?|runtimeconfig|privateurl|host|ipaddress|clientid|authenticationdata|connectiondetails)$/i.test(
          normalized,
        ) && Object.hasOwn(safe({ [key]: null }) as object, key)
      );
    });
    return Object.fromEntries(rows.map(([key, v]) => [key, filterSpecification(v, key)]));
  }
  if (typeof value !== 'string') return value;
  if (field === 'sources' && publicDocument(value)) return value;
  if (/-----BEGIN|-----END/.test(value)) return '[redacted]';
  return value.split(/\r?\n/).map(lineForExport).join('\n');
}
