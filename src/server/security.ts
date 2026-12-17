import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { UserRole } from '../shared/types.ts';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  full_name: string;
  company_id?: string | null;
  is_demo?: boolean;
  demo_workspace_id?: string | null;
  iat: number;
  exp: number;
}

const SESSION_COOKIE_NAME = 'sahara_session';
export const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours
export const DEMO_TOKEN_TTL_SECONDS = 60 * 60 * 2; // 2 hours for isolated demo workspaces

// Process-local ephemeral secret for non-production preview when JWT_SECRET is unset
let ephemeralDevSecret: string | null = null;

function getSigningSecret(): string {
  const configured = (process.env.JWT_SECRET || '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (configured.length >= 32) {
    return configured;
  }

  if (isProd) {
    throw new Error(
      'Server authentication is not configured: JWT_SECRET (at least 32 characters) must be set in production.'
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signSessionToken(
  user: Omit<SessionTokenPayload, 'iat' | 'exp'>,
  ttlSeconds: number = TOKEN_TTL_SECONDS
): string {
  const secret = getSigningSecret();
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      ...user,
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const secret = getSigningSecret();
    const [header, payload, signature] = parts;
    const decodedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string; typ?: string };
    if (decodedHeader.alg !== 'HS256') {
      return null;
    }

    const expectedSig = base64UrlEncode(
      crypto
        .createHmac('sha256', secret)
        .update(`${header}.${payload}`)
        .digest()
    );

    const a = Buffer.from(signature);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const decoded = JSON.parse(base64UrlDecode(payload)) as SessionTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!decoded.exp || decoded.exp < now || !decoded.sub || !decoded.role) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function extractTokenFromRequest(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }

  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }

  return { token: null, viaCookie: false };
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  maxAgeSeconds: number = TOKEN_TTL_SECONDS
): void {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http');
  const isSecure = proto.includes('https');
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecure) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http');
  const isSecure = proto.includes('https');
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isSecure) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function verifyCsrfProtection(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  // Requests authenticated via explicit Bearer header or custom X-Requested-With header resist CSRF
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }

  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      error: 'Please include at least one letter and one number in your password.',
    };
  }
  return { valid: true };
}

// Process-local sliding-window rate limiter for single-instance MVP auth endpoints.
// Note: Multi-instance production deployments require a shared distributed store (e.g. Redis).
interface RateLimitBucket {
  timestamps: number[];
  expiresAt: number;
}

const rateLimitBuckets = new Map<string, RateLimitBucket>();
const MAX_RATE_LIMIT_BUCKETS = 10_000;
const PRUNE_INTERVAL_CALLS = 100;
let rateLimitCallCounter = 0;

function normalizeIp(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'unknown';
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = normalizeIp(ip);
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized) ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:')
  );
}

/**
 * Resolves a client IP for rate limiting without allowing client-controlled
 * forwarding headers (X-Forwarded-For, X-Real-IP, Forwarded) to bypass limits.
 * Only trusts the single proxy-appended hop when Express `trust proxy` is
 * explicitly enabled AND the direct socket peer is a local/private proxy.
 */
export function getRateLimitClientIp(req: Request): string {
  const socketIp = normalizeIp(req.socket?.remoteAddress);
  const trustProxy = req.app?.get('trust proxy');

  if (!trustProxy || !isPrivateOrLoopbackIp(socketIp)) {
    return socketIp;
  }

  // Express computes req.ip using the rightmost trusted proxy hop count, ignoring client-prepended values.
  const trustedIp = normalizeIp(req.ip);
  return trustedIp !== 'unknown' ? trustedIp : socketIp;
}

export function pruneExpiredRateLimits(nowMs = Date.now()): number {
  let removed = 0;
  for (const [key, bucket] of rateLimitBuckets.entries()) {
    if (bucket.expiresAt <= nowMs || bucket.timestamps.length === 0) {
      rateLimitBuckets.delete(key);
      removed += 1;
    }
  }
  return removed;
}

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSeconds?: number } {
  rateLimitCallCounter += 1;
  if (
    rateLimitCallCounter % PRUNE_INTERVAL_CALLS === 0 ||
    rateLimitBuckets.size >= 250
  ) {
    pruneExpiredRateLimits(nowMs);
  }

  const cutoff = nowMs - windowMs;
  const existingBucket = rateLimitBuckets.get(key);
  const existing = existingBucket
    ? existingBucket.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (existing.length >= maxAttempts) {
    const oldest = existing[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateLimitBuckets.set(key, {
      timestamps: existing,
      expiresAt: existing[existing.length - 1] + windowMs,
    });
    return { allowed: false, retryAfterSeconds };
  }

  if (!existingBucket && rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    pruneExpiredRateLimits(nowMs);
    if (rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = rateLimitBuckets.keys().next().value;
      if (oldestKey !== undefined) {
        rateLimitBuckets.delete(oldestKey);
      }
    }
  }

  existing.push(nowMs);
  rateLimitBuckets.set(key, {
    timestamps: existing,
    expiresAt: nowMs + windowMs,
  });
  return { allowed: true };
}

export function clearRateLimit(key: string): void {
  rateLimitBuckets.delete(key);
}

export function resetAllRateLimits(): void {
  rateLimitBuckets.clear();
  rateLimitCallCounter = 0;
}

export function getRateLimitBucketCount(): number {
  return rateLimitBuckets.size;
}
