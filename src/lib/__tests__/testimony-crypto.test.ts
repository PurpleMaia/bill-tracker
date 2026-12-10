import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  decryptContent,
  encryptContent,
  isEncryptedContent,
  loadTestimonyKey,
  parseKey,
} from '@/lib/testimony/testimony-crypto';

const key = randomBytes(32);
const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Aloha, chair.' }] }] };
const ID = '11111111-1111-1111-1111-111111111111';

describe('testimony-crypto', () => {
  it('round-trips a Tiptap document', () => {
    const env = encryptContent(doc, key, ID);
    expect(isEncryptedContent(env)).toBe(true);
    expect(JSON.stringify(env)).not.toContain('Aloha');
    expect(decryptContent(env, key, ID)).toEqual(doc);
  });

  it('binds to the id regardless of case, as Postgres matches UUIDs', () => {
    const upper = 'ABCDEF01-2345-6789-ABCD-EF0123456789';
    expect(decryptContent(encryptContent(doc, key, upper), key, upper.toLowerCase())).toEqual(doc);
  });

  it('uses a fresh IV each time', () => {
    expect(encryptContent(doc, key, ID).iv).not.toBe(encryptContent(doc, key, ID).iv);
  });

  it('passes plaintext through unchanged', () => {
    expect(decryptContent(doc, key, ID)).toBe(doc);
    expect(decryptContent(doc, null, ID)).toBe(doc);
    expect(decryptContent({}, null, ID)).toEqual({});
  });

  it('rejects a ciphertext moved to another testimony', () => {
    const env = encryptContent(doc, key, ID);
    expect(() => decryptContent(env, key, '22222222-2222-2222-2222-222222222222')).toThrow();
  });

  it('rejects the wrong key, a tampered ciphertext, and a missing key', () => {
    const env = encryptContent(doc, key, ID);
    expect(() => decryptContent(env, randomBytes(32), ID)).toThrow();
    const ct = Buffer.from(env.ct, 'base64');
    ct[0] ^= 1;
    expect(() => decryptContent({ ...env, ct: ct.toString('base64') }, key, ID)).toThrow();
    expect(() => decryptContent(env, null, ID)).toThrow(/not set/);
  });

  it('parses only 32-byte keys', () => {
    expect(parseKey(key.toString('base64'))).toEqual(key);
    expect(() => parseKey(randomBytes(16).toString('base64'))).toThrow();
  });

  it('requires the key in production only', () => {
    expect(loadTestimonyKey({ NODE_ENV: 'development' })).toBeNull();
    expect(() => loadTestimonyKey({ NODE_ENV: 'production' })).toThrow();
    expect(loadTestimonyKey({ NODE_ENV: 'production', TESTIMONY_ENCRYPTION_KEY: key.toString('base64') })).toEqual(key);
  });
});
