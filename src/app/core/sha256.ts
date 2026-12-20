export async function sha256(bytes: BufferSource): Promise<string> {
  if (!globalThis.crypto?.subtle)
    throw new Error('SHA-256 is unavailable. Open Studio over HTTPS or localhost.');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
