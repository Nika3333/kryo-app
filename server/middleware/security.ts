import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'kryo_session';
export const OAUTH_STATE_COOKIE_NAME = 'kryo_oauth_state';

// ---------------------------------------------------------------------------
// 1. Security Headers (Helmet-grade hardening without extra dependencies)
// ---------------------------------------------------------------------------
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');

  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ');
  res.setHeader('Content-Security-Policy', csp);

  if (isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
}

// ---------------------------------------------------------------------------
// 2. Cookie & Hashing Helpers
// ---------------------------------------------------------------------------
export function isSecureRequest(req: Request): boolean {
  return Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      process.env.NODE_ENV === 'production'
  );
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=2592000'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

// ---------------------------------------------------------------------------
// 3. Sliding-Window Rate Limiter & Brute-Force Lockout
// ---------------------------------------------------------------------------
interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
}) {
  const buckets = new Map<string, Bucket>();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }, Math.max(30_000, options.windowMs));
  cleanup.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.KRYO_DISABLE_RATE_LIMIT === '1') {
      next();
      return;
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > options.max) {
      const retrySecs = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySecs));
      res.status(429).json({
        error: options.message || 'Too many requests. Please try again shortly.'
      });
      return;
    }

    next();
  };
}

const loginFailures = new Map<string, { count: number; lockedUntil: number }>();

export function checkAccountLockout(email: string): { locked: boolean; retrySeconds: number } {
  if (process.env.KRYO_DISABLE_RATE_LIMIT === '1') {
    return { locked: false, retrySeconds: 0 };
  }
  const key = email.toLowerCase();
  const rec = loginFailures.get(key);
  if (!rec) return { locked: false, retrySeconds: 0 };
  const now = Date.now();
  if (rec.lockedUntil > now) {
    return { locked: true, retrySeconds: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
    loginFailures.delete(key);
  }
  return { locked: false, retrySeconds: 0 };
}

export function recordFailedLogin(email: string): void {
  if (process.env.KRYO_DISABLE_RATE_LIMIT === '1') return;
  const key = email.toLowerCase();
  const prev = loginFailures.get(key) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const lockedUntil = nextCount >= 8 ? Date.now() + 15 * 60_000 : 0;
  loginFailures.set(key, { count: nextCount, lockedUntil });
}

export function clearFailedLogins(email: string): void {
  loginFailures.delete(email.toLowerCase());
}

// ---------------------------------------------------------------------------
// 4. CSRF Origin Protection & Input Validation Helpers
// ---------------------------------------------------------------------------
export function getAllowedOrigins(): string[] {
  const raw = [process.env.ALLOWED_ORIGINS || '', process.env.APP_URL || ''].join(',');
  return raw
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function csrfOriginCheck(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  // Exempt Apple's cross-site form_post OAuth callback (protected by one-time state token)
  if (req.path === '/v1/auth/oauth/apple/callback') {
    next();
    return;
  }

  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const host = req.headers.host;
  const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const sameHostOrigins = host ? [`${proto}://${host}`, `https://${host}`, `http://${host}`] : [];
  const allowed = new Set([...sameHostOrigins, ...getAllowedOrigins()]);

  if (!allowed.has(normalizedOrigin)) {
    res.status(403).json({ error: 'Cross-origin request blocked by CSRF policy' });
    return;
  }

  next();
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (password.length > 128) return 'Password must be 128 characters or fewer';
  if (!/[A-Za-z]/.test(password)) return 'Password must include at least one letter';
  if (!/\d/.test(password)) return 'Password must include at least one number';
  return null;
}

export function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .trim()
    .slice(0, maxLen);
}

export function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}
