/**
 * Encryption at rest for testimony bodies (`testimonies.content_json`), drafts
 * and submitted alike.
 *
 * The Tiptap document is stored as an envelope object in the same jsonb
 * column, so no schema change is needed and plaintext rows (written before
 * this existed, or with no key configured) still read as-is:
 *
 *   { "__enc": "aes-256-gcm:v1", "iv": b64, "tag": b64, "ct": b64 }
 *
 * The testimony id is bound in as additional authenticated data, so a
 * ciphertext copied onto another row fails to decrypt instead of showing that
 * row's owner someone else's testimony.
 *
 * Pure apart from reading the key from the environment (loadTestimonyKey).
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export const ENVELOPE_VERSION = 'aes-256-gcm:v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;

export interface EncryptedContent {
  __enc: typeof ENVELOPE_VERSION;
  iv: string;
  tag: string;
  ct: string;
}

/** Whether a stored `content_json` value is an encryption envelope. */
export function isEncryptedContent(value: unknown): value is EncryptedContent {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.__enc === ENVELOPE_VERSION &&
    typeof v.iv === 'string' &&
    typeof v.tag === 'string' &&
    typeof v.ct === 'string'
  );
}

/** Decodes a base64 key, throwing unless it is exactly 32 bytes. */
export function parseKey(base64: string): Buffer {
  const key = Buffer.from(base64.trim(), 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(`TESTIMONY_ENCRYPTION_KEY must be ${KEY_BYTES} bytes, base64-encoded (got ${key.length})`);
  }
  return key;
}

/**
 * The key from TESTIMONY_ENCRYPTION_KEY, or null when it is unset outside
 * production (testimony is then stored in plaintext). Unset in production throws,
 * so a misconfigured deploy fails loudly instead of quietly writing plaintext.
 */
export function loadTestimonyKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const raw = env.TESTIMONY_ENCRYPTION_KEY;
  if (raw && raw.trim()) return parseKey(raw);
  if (env.NODE_ENV === 'production') {
    throw new Error('TESTIMONY_ENCRYPTION_KEY is not set');
  }
  return null;
}

/**
 * The authenticated data binding a body to its row: the id in Postgres's
 * canonical lowercase form, so an id spelled in uppercase by a caller (which
 * Postgres still matches) seals the same way the stored row's id opens it.
 */
function aad(testimonyId: string): Buffer {
  return Buffer.from(testimonyId.toLowerCase(), 'utf8');
}

/** Encrypts a testimony body, bound to its testimony id. */
export function encryptContent(content: unknown, key: Buffer, testimonyId: string): EncryptedContent {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aad(testimonyId));
  const ct = Buffer.concat([cipher.update(JSON.stringify(content ?? {}), 'utf8'), cipher.final()]);
  return {
    __enc: ENVELOPE_VERSION,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ct: ct.toString('base64'),
  };
}

/**
 * The plaintext body of a stored `content_json` value. Plaintext values pass
 * through unchanged; an envelope needs the key and the row's own id, and
 * throws if either is wrong or the ciphertext was tampered with.
 */
export function decryptContent(stored: unknown, key: Buffer | null, testimonyId: string): unknown {
  if (!isEncryptedContent(stored)) return stored;
  if (!key) throw new Error('Testimony is encrypted but TESTIMONY_ENCRYPTION_KEY is not set');
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(stored.iv, 'base64'));
  decipher.setAAD(aad(testimonyId));
  decipher.setAuthTag(Buffer.from(stored.tag, 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(stored.ct, 'base64')), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}
