// Автентифікація адміністратора: scrypt для паролів + підписаний (HMAC-SHA256) токен у httpOnly cookie.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const COOKIE_NAME = 'pr_admin';
export const SESSION_TTL_SEC = 60 * 60 * 8; // 8 годин

const DEV_SECRET = 'dev-only-insecure-secret-change-me-please-0123456789';
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET (мін. 32 символи) не задано');
  return DEV_SECRET;
}

export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const a = Buffer.from(scryptSync(password, salt, 64).toString('hex'));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (data: string) => createHmac('sha256', secret()).update(data).digest('base64url');

export function createToken(adminId: number, now = Date.now()): string {
  const payload = b64(JSON.stringify({ sub: adminId, exp: Math.floor(now / 1000) + SESSION_TTL_SEC }));
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string | undefined | null, now = Date.now()): { sub: number } | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof data.sub !== 'number' || typeof data.exp !== 'number' || data.exp < now / 1000) return null;
    return { sub: data.sub };
  } catch {
    return null;
  }
}

// Примітивний rate-limit для входу (у памʼяті процесу).
const attempts = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60_000;
const MAX = 8;
export function loginRateLimited(key: string, now = Date.now()): boolean {
  const a = attempts.get(key);
  if (!a || now - a.first > WINDOW) return false;
  return a.n >= MAX;
}
export function registerFailedLogin(key: string, now = Date.now()) {
  const a = attempts.get(key);
  if (!a || now - a.first > WINDOW) attempts.set(key, { n: 1, first: now });
  else a.n++;
}
export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
