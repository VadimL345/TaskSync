import { encrypt, decrypt } from '../../utils/crypto';

describe('crypto utils', () => {
  describe('without ENCRYPTION_KEY', () => {
    beforeEach(() => { delete process.env.ENCRYPTION_KEY; });

    it('encrypt returns the plaintext unchanged', () => {
      expect(encrypt('secret-token')).toBe('secret-token');
    });

    it('decrypt returns the plaintext unchanged when not prefixed', () => {
      expect(decrypt('plain-text')).toBe('plain-text');
    });
  });

  describe('with ENCRYPTION_KEY set', () => {
    const originalKey = process.env.ENCRYPTION_KEY;

    beforeAll(() => {
      // 64-char hex = 32 bytes for AES-256
      process.env.ENCRYPTION_KEY = 'a'.repeat(64);
    });

    afterAll(() => {
      if (originalKey) process.env.ENCRYPTION_KEY = originalKey;
      else delete process.env.ENCRYPTION_KEY;
    });

    it('encrypt returns a string with the enc: prefix', () => {
      expect(encrypt('my-token')).toMatch(/^enc:/);
    });

    it('decrypt correctly recovers the original plaintext', () => {
      const original = 'super-secret-oauth-token-12345';
      const ciphertext = encrypt(original);
      expect(decrypt(ciphertext)).toBe(original);
    });

    it('each encrypt call produces a unique ciphertext (random IV)', () => {
      const a = encrypt('same');
      const b = encrypt('same');
      expect(a).not.toBe(b);
    });

    it('decrypt returns plaintext as-is when it lacks the enc: prefix', () => {
      expect(decrypt('not-encrypted')).toBe('not-encrypted');
    });
  });
});
