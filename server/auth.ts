import crypto from 'node:crypto';
import type { UserRole } from '../src/utils/schoolLogic';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_AES_KEY = crypto
  .createHash('sha256')
  .update(`abu_edwad_baneen::auth::${SESSION_SECRET}`, 'utf8')
  .digest();

export const SESSION_COOKIE_NAME = 'abu_edwad_session';
export const DEFAULT_TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
export const PERSISTENT_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const USERNAME_HASH_SALT = 'abu_edwad_baneen::uname::v1';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  rememberMe?: boolean;
  iat: number;
  exp: number;
}

export function hashUsername(username: string): string {
  const normalized = username.trim().toLowerCase();
  return crypto.scryptSync(normalized, USERNAME_HASH_SALT, 32).toString('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function timingSafeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Encrypt and authenticate every session token using AES-256-GCM (without storing usernames)
export function signAuthToken(payload: {
  sub: string;
  role: UserRole;
  rememberMe?: boolean;
}): string {
  const now = Date.now();
  const ttl = payload.rememberMe ? PERSISTENT_TOKEN_TTL_MS : DEFAULT_TOKEN_TTL_MS;
  const fullPayload: AuthTokenPayload = {
    sub: payload.sub,
    role: payload.role,
    rememberMe: Boolean(payload.rememberMe),
    iat: now,
    exp: now + ttl,
  };

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TOKEN_AES_KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(fullPayload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, encB64] = parts;
  if (!ivB64 || !tagB64 || !encB64) return null;

  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(encB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', TOKEN_AES_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString('utf8')) as AuthTokenPayload;

    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'student') ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function encryptVaultValue(plaintext: string, keyBuf: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptVaultValue(ciphertext: string | null | undefined, keyBuf: Buffer): string | null {
  if (!ciphertext || typeof ciphertext !== 'string') return null;
  const parts = ciphertext.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const [, ivB64, tagB64, encB64] = parts;
  if (!ivB64 || !tagB64 || !encB64) return null;
  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(encB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

const SERVER_PASS_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function generateServerPassword(length = 8): string {
  const safeLen = Math.max(6, Math.min(24, Math.floor(length)));
  let out = '';
  for (let i = 0; i < safeLen; i += 1) {
    out += SERVER_PASS_CHARSET[crypto.randomInt(0, SERVER_PASS_CHARSET.length)];
  }
  return out;
}

