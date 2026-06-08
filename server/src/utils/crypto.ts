import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const ENCRYPTED_PREFIX = 'enc:';

if (!process.env.ENCRYPTION_KEY) {
  console.warn('[Crypto] WARNING: ENCRYPTION_KEY not set — OAuth tokens will be stored in plaintext. Set a 64-char hex key in .env.');
}

function getKey(): Buffer | null {
  if (!process.env.ENCRYPTION_KEY) return null;
  return Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
}

export function encrypt(text: string): string {
  const key = getKey();
  if (!key) return text;
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENCRYPTED_PREFIX + iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted.toString('hex');
}

export function decrypt(text: string): string {
  if (!text.startsWith(ENCRYPTED_PREFIX)) return text; // stored without encryption key
  const key = getKey();
  if (!key) throw new Error('ENCRYPTION_KEY is required to decrypt stored credentials.');
  const [ivHex, tagHex, encHex] = text.slice(ENCRYPTED_PREFIX.length).split(':');
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]).toString('utf8');
}
