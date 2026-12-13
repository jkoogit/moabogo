import crypto from 'node:crypto';
import { resolveJwtSecret } from './tokenService';

const CIPHER_PREFIX = 'v1';

function resolveEncryptionKey(): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
  const base = raw && raw.length >= 16 ? Buffer.from(raw, 'utf8') : resolveJwtSecret();
  return crypto.createHash('sha256').update(base).digest();
}

/**
 * AES-256-GCM 으로 민감 문자열(계좌번호 등)을 암호화합니다.
 */
export function encryptSecret(plainText: string): string {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * AES-256-GCM 암호문을 복호화합니다.
 */
export function decryptSecret(cipherText: string): string {
  const parts = cipherText.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
    throw new Error('지원하지 않는 암호문 형식입니다.');
  }
  const key = resolveEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const data = Buffer.from(parts[3], 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/**
 * V0001 users.password_hash(VARCHAR(128)) 제약을 준수하는 scrypt 솔트 해시(97자)를 생성합니다.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * scrypt 솔트 해시를 상수 시간 비교로 검증합니다.
 */
export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * 오프라인 세션 원문 토큰을 SHA-256 hex(64자)로 해시합니다.
 */
export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/**
 * 계좌번호 마스킹 문자열을 생성합니다.
 */
export function maskAccountNumberServer(rawAccountNo: string): string {
  const digits = rawAccountNo.replace(/[^0-9]/g, '');
  if (digits.length <= 4) return '****';
  if (digits.length <= 8) return `${digits.slice(0, 2)}****${digits.slice(-2)}`;
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}
