import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { DbAdapter } from '../db/client.js';
import { DEFAULT_LOG_DATE } from '../db/seed.js';
import {
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  checkAccountLockout,
  clampNum,
  clearFailedLogins,
  clearSessionCookie,
  createRateLimiter,
  isSecureRequest,
  parseCookies,
  recordFailedLogin,
  sanitizeText,
  setSessionCookie,
  sha256Hex,
  validatePasswordStrength
} from '../middleware/security.js';
import {
  analyzeMealVision,
  analyzeNutritionLabel,
  generateCoachReply,
  parseNaturalMealDescription
} from '../services/aiParser.js';
import {
  DEFAULT_MEAL_REMINDERS,
  getVapidPublicKey,
  isPushConfigured,
  sanitizeReminders,
  sendPushToAdmins,
  sendPushToUser
} from '../services/pushService.js';
import {
  buildAuthorizeUrl,
  consumeOAuthState,
  createOAuthState,
  exchangeOAuthCode,
  getAppBaseUrl,
  isValidProvider,
  listOAuthProviders,
  type OAuthProviderId
} from '../services/oauth.js';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

// Precomputed once so login always executes scrypt even for nonexistent emails
const DUMMY_PASSWORD_HASH = hashPassword('kryo-dummy-constant-time-check-99');

function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  const target = storedHash && storedHash.includes(':') ? storedHash : DUMMY_PASSWORD_HASH;
  const [salt, keyHex] = target.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  const matches = timingSafeEqual(derived, storedBuf);
  return Boolean(storedHash && storedHash.includes(':') && matches);
}

function extractRawToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token || null;
  }
  return null;
}

async function resolveSession(
  req: Request,
  db: DbAdapter
): Promise<{ userId: string; tokenHash: string } | null> {
  const rawToken = extractRawToken(req);
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const row = await db.queryOne<{ user_id: string; expires_at: string | null }>(
    'SELECT user_id, expires_at FROM sessions WHERE token = $1',
    [tokenHash]
  );
  if (!row) return null;

  if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
    await db.execute('DELETE FROM sessions WHERE token = $1', [tokenHash]);
    return null;
  }

  return { userId: row.user_id, tokenHash };
}

async function createSession(db: DbAdapter, userId: string): Promise<string> {
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 86400_000).toISOString();
  await db.execute(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES ($1,$2,$3,$4)',
    [tokenHash, userId, expiresAt, now.toISOString()]
  );
  return rawToken;
}

function setOAuthStateCookie(
  req: Request,
  res: Response,
  state: string,
  provider: OAuthProviderId
): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(state)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=600'
  ];
  if (provider === 'apple' && secure) {
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
    if (secure) parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthStateCookie(req: Request, res: Response): void {
  const parts = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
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

interface UserRow {
  id: string;
  name: string;
  handle: string;
  email?: string | null;
  password_hash?: string | null;
  birth_date?: string | null;
  onboarding_done?: number | null;
  avatar_url?: string | null;
  age: number;
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  activity_level: string;
  goal_strategy: string;
  units: string;
  apple_health_sync: number;
  target_kcal: number;
  target_protein: number;
  target_carbs: number;
  target_fat: number;
  tdee_kcal: number;
  updated_at: string;
}

interface MealRow {
  id: string;
  user_id: string;
  log_date: string;
  time: string;
  meal_type: string;
  name: string;
  art: string;
  source: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  created_at: string;
}

interface FoodRow {
  id: string;
  name: string;
  art: string;
  brand: string;
  category: string;
  serving: string;
  serving_grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  potassium: number;
  iron: number;
  verified: number;
  upc: string | null;
  nutri_grade: string | null;
  sugar: number | null;
  sodium: number | null;
  user_id?: string | null;
}

function formatUserProfile(u: UserRow) {
  return {
    id: u.id,
    name: u.name,
    handle: u.handle,
    email: u.email ?? null,
    birthDate: u.birth_date ?? null,
    onboardingDone: Boolean(u.onboarding_done),
    avatarUrl: u.avatar_url ?? null,
    age: Number(u.age),
    heightCm: Number(u.height_cm),
    weightKg: Number(u.weight_kg),
    targetWeightKg: Number(u.target_weight_kg),
    activityLevel: u.activity_level,
    goalStrategy: u.goal_strategy,
    units: u.units,
    appleHealthSync: Boolean(u.apple_health_sync),
    targetKcal: Number(u.target_kcal),
    targetProtein: Number(u.target_protein),
    targetCarbs: Number(u.target_carbs),
    targetFat: Number(u.target_fat),
    tdeeKcal: Number(u.tdee_kcal),
    updatedAt: u.updated_at
  };
}

function formatFood(f: FoodRow) {
  return {
    id: f.id,
    name: f.name,
    art: f.art,
    brand: f.brand,
    category: f.category,
    serving: f.serving,
    servingGrams: Number(f.serving_grams),
    kcal: Number(f.kcal),
    p: Number(f.protein),
    c: Number(f.carbs),
    f: Number(f.fat),
    fiber: Number(f.fiber),
    potassium: Number(f.potassium),
    iron: Number(f.iron),
    verified: Boolean(f.verified),
    upc: f.upc,
    nutriGrade: f.nutri_grade || 'A',
    sugar: Number(f.sugar ?? 0),
    sodium: Number(f.sodium ?? 0)
  };
}

function formatMeal(m: MealRow) {
  return {
    id: m.id,
    logDate: m.log_date,
    time: m.time,
    mealType: m.meal_type,
    name: m.name,
    art: m.art,
    source: m.source,
    grams: Number(m.grams),
    kcal: Number(m.kcal),
    p: Number(m.protein),
    c: Number(m.carbs),
    f: Number(m.fat)
  };
}

async function buildDailySummary(db: DbAdapter, userId: string, date: string) {
  const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
  const meals = await db.query<MealRow>(
    'SELECT * FROM meal_logs WHERE user_id = $1 AND log_date = $2 ORDER BY time ASC, created_at ASC',
    [userId, date]
  );

  const totals = meals.reduce(
    (acc, m) => {
      acc.kcal += Number(m.kcal);
      acc.p += Number(m.protein);
      acc.c += Number(m.carbs);
      acc.f += Number(m.fat);
      return acc;
    },
    { kcal: 0, p: 0, c: 0, f: 0 }
  );

  const targetKcal = Number(user?.target_kcal ?? 2050);
  const targetP = Number(user?.target_protein ?? 185);
  const targetC = Number(user?.target_carbs ?? 200);
  const targetF = Number(user?.target_fat ?? 56);

  const remKcal = Math.max(0, Math.round(targetKcal - totals.kcal));
  const remP = Math.max(0, Math.round(targetP - totals.p));
  const remC = Math.max(0, Math.round(targetC - totals.c));
  const remF = Math.max(0, Math.round(targetF - totals.f));

  const recommendedRows = await db.query<FoodRow>(
    'SELECT * FROM foods WHERE verified = 1 AND upc IS NULL ORDER BY protein DESC LIMIT 40'
  );
  const eatenNames = new Set(meals.map(m => m.name.trim().toLowerCase()));
  const candidates = recommendedRows.filter(f => !eatenNames.has(f.name.trim().toLowerCase()));

  // Score foods by how well they fit the user's remaining calories & macros
  const idealMealKcal = remKcal > 0 ? Math.min(600, Math.max(120, Math.round(remKcal * 0.45))) : 200;
  const filteredRecommended = candidates
    .sort((a, b) => {
      const score = (f: FoodRow) => {
        const kcal = Number(f.kcal || 0);
        const p = Number(f.protein || 0);
        const c = Number(f.carbs || 0);
        const fat = Number(f.fat || 0);
        let s = 0;
        // Strongly penalize foods that blow past remaining calories
        if (remKcal > 0 && kcal > remKcal) s -= (kcal - remKcal) * 2.5;
        // Prefer meals close to a practical next-meal portion
        s -= Math.abs(kcal - idealMealKcal) * 0.2;
        // Bonus for filling the macros the user still needs most
        if (remP > 0) s += Math.min(p, remP) * 2.4;
        if (remC > 0) s += Math.min(c, remC) * 0.6;
        if (remF > 0) s += Math.min(fat, remF) * 0.5;
        if (fat > remF && remF < 15) s -= (fat - remF) * 2.0;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, 4);

  return {
    date,
    targets: {
      kcal: targetKcal,
      protein: targetP,
      carbs: targetC,
      fat: targetF,
      tdee: Number(user?.tdee_kcal ?? 2540)
    },
    totals: {
      kcal: Math.round(totals.kcal),
      protein: Math.round(totals.p * 10) / 10,
      carbs: Math.round(totals.c * 10) / 10,
      fat: Math.round(totals.f * 10) / 10
    },
    remaining: {
      kcal: remKcal,
      protein: remP,
      carbs: remC,
      fat: remF
    },
    meals: meals.map(formatMeal),
    recommended: filteredRecommended.map(formatFood)
  };
}

function getSafeDateParam(raw: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  return DEFAULT_LOG_DATE;
}

export function createV1Router(db: DbAdapter): Router {
  const router = Router();

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 20,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts. Please wait 15 minutes.'
  });

  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await resolveSession(req, db);
      if (!session) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      res.locals.userId = session.userId;
      res.locals.sessionTokenHash = session.tokenHash;
      next();
    } catch (err) {
      next(err);
    }
  };

  // Healthcheck (public)
  router.get('/health', async (_req, res) => {
    res.json({
      ok: true,
      service: 'kryo-api',
      dialect: db.dialect,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
      timestamp: new Date().toISOString()
    });
  });

  // -------------------------------------------------------------------------
  // 0. Public Authentication Endpoints (/v1/auth/*)
  // -------------------------------------------------------------------------
  router.get('/auth/providers', (req, res) => {
    res.json({
      providers: listOAuthProviders(),
      callbackBaseUrl: `${getAppBaseUrl(req)}/v1/auth/oauth`
    });
  });

  router.post('/auth/register', authLimiter, async (req, res, next) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!name) {
        res.status(400).json({ error: 'Name is required' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Valid email address is required' });
        return;
      }
      const pwErr = validatePasswordStrength(password);
      if (pwErr) {
        res.status(400).json({ error: pwErr });
        return;
      }

      const existing = await db.queryOne<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );
      if (existing) {
        res.status(409).json({ error: 'An account with that email already exists' });
        return;
      }

      const id = `u_${Date.now()}_${randomBytes(6).toString('hex')}`;
      const handleBase = email.split('@')[0].replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 24) || 'user';
      const handle = `@${handleBase}`;
      const now = new Date().toISOString();
      const passwordHash = hashPassword(password);

      await db.execute(
        `INSERT INTO users (
          id, name, handle, email, password_hash, age, height_cm, weight_kg, target_weight_kg,
          activity_level, goal_strategy, units, apple_health_sync,
          target_kcal, target_protein, target_carbs, target_fat, tdee_kcal, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          id,
          name,
          handle,
          email,
          passwordHash,
          25,
          175,
          75,
          72,
          'Moderately Active (4-5x/wk)',
          'Cut (-0.5 kg/wk)',
          'Metric (kg / g)',
          0,
          2050,
          150,
          210,
          65,
          2400,
          now
        ]
      );

      const token = await createSession(db, id);
      setSessionCookie(req, res, token);
      const userRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
      res.status(201).json({
        token,
        user: userRow ? formatUserProfile(userRow) : null,
        providers: [],
        hasPassword: true
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', authLimiter, async (req, res, next) => {
    try {
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const lockout = checkAccountLockout(email);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retrySeconds));
        res.status(429).json({
          error: `Account temporarily locked after failed attempts. Try again in ${Math.ceil(lockout.retrySeconds / 60)} min.`
        });
        return;
      }

      const userRow = await db.queryOne<UserRow>(
        'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );
      const passwordOk = verifyPassword(password, userRow?.password_hash);
      if (!userRow || !passwordOk) {
        recordFailedLogin(email);
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      clearFailedLogins(email);
      const token = await createSession(db, userRow.id);
      setSessionCookie(req, res, token);
      const identities = await db.query<{ provider: string }>(
        'SELECT provider FROM user_identities WHERE user_id = $1',
        [userRow.id]
      );
      res.json({
        token,
        user: formatUserProfile(userRow),
        providers: identities.map(i => i.provider),
        hasPassword: Boolean(userRow.password_hash)
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', async (req, res, next) => {
    try {
      const session = await resolveSession(req, db);
      if (session) {
        await db.execute('DELETE FROM sessions WHERE token = $1', [session.tokenHash]);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Start OAuth 2.0 / OIDC login flow (Google, Apple, GitHub, Microsoft)
  router.get('/auth/oauth/:provider', authLimiter, (req, res) => {
    const provider = String(req.params.provider || '').toLowerCase();
    if (!isValidProvider(provider)) {
      res.status(404).json({ error: 'Unknown sign-in provider' });
      return;
    }

    const { state, challenge } = createOAuthState(provider);
    const url = buildAuthorizeUrl(provider, req, state, challenge);
    if (!url) {
      const msg = `${provider.charAt(0).toUpperCase() + provider.slice(1)} sign-in is not configured on this server yet.`;
      if (req.headers.accept?.includes('application/json')) {
        res.status(503).json({ error: msg });
      } else {
        res.redirect(`/?auth_error=${encodeURIComponent(msg)}`);
      }
      return;
    }

    setOAuthStateCookie(req, res, state, provider);
    res.redirect(url);
  });

  async function handleOAuthCallback(req: Request, res: Response, providerOverride?: string) {
    const provider = String(providerOverride || req.params.provider || '').toLowerCase();
    if (!isValidProvider(provider)) {
      res.redirect('/?auth_error=' + encodeURIComponent('Unknown sign-in provider'));
      return;
    }

    const source = req.method === 'POST' ? req.body ?? {} : req.query;
    const errorParam = typeof source.error === 'string' ? source.error : '';
    if (errorParam) {
      clearOAuthStateCookie(req, res);
      res.redirect('/?auth_error=' + encodeURIComponent(`Sign-in canceled (${errorParam})`));
      return;
    }

    const code = typeof source.code === 'string' ? source.code : '';
    const state = typeof source.state === 'string' ? source.state : '';
    const cookies = parseCookies(req.headers.cookie);
    const stateCookie = cookies[OAUTH_STATE_COOKIE_NAME];
    clearOAuthStateCookie(req, res);

    // Apple form_post may omit SameSite=Lax cookie on HTTP; always enforce one-time server state match
    const cookieMatches = provider === 'apple' && !stateCookie ? true : stateCookie === state;
    const pending = state && cookieMatches ? consumeOAuthState(state, provider) : null;
    if (!code || !pending) {
      res.redirect('/?auth_error=' + encodeURIComponent('Invalid or expired sign-in state. Please try again.'));
      return;
    }

    try {
      const oauthProfile = await exchangeOAuthCode(provider, req, code, pending.verifier);

      // 1. Existing linked identity?
      const existingIdentity = await db.queryOne<{ user_id: string }>(
        'SELECT user_id FROM user_identities WHERE provider = $1 AND provider_user_id = $2',
        [oauthProfile.provider, oauthProfile.providerUserId]
      );

      let userId: string | null = existingIdentity?.user_id ?? null;

      // 2. Link to existing account ONLY when email is verified by provider
      if (!userId && oauthProfile.emailVerified) {
        const existingUser = await db.queryOne<{ id: string }>(
          'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
          [oauthProfile.email]
        );
        if (existingUser) {
          userId = existingUser.id;
          await db.execute(
            `INSERT INTO user_identities (id, user_id, provider, provider_user_id, email, created_at)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              `id_${Date.now()}_${randomBytes(4).toString('hex')}`,
              userId,
              oauthProfile.provider,
              oauthProfile.providerUserId,
              oauthProfile.email,
              new Date().toISOString()
            ]
          );
        }
      }

      // 3. Otherwise create a brand-new isolated user account
      if (!userId) {
        userId = `u_${Date.now()}_${randomBytes(6).toString('hex')}`;
        const handleBase =
          oauthProfile.email.split('@')[0].replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 24) || 'user';
        const now = new Date().toISOString();

        await db.execute(
          `INSERT INTO users (
            id, name, handle, email, password_hash, age, height_cm, weight_kg, target_weight_kg,
            activity_level, goal_strategy, units, apple_health_sync,
            target_kcal, target_protein, target_carbs, target_fat, tdee_kcal, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
          [
            userId,
            sanitizeText(oauthProfile.name, 80) || handleBase,
            `@${handleBase}`,
            oauthProfile.email,
            '',
            25,
            175,
            75,
            72,
            'Moderately Active (4-5x/wk)',
            'Cut (-0.5 kg/wk)',
            'Metric (kg / g)',
            0,
            2050,
            150,
            210,
            65,
            2400,
            now
          ]
        );

        await db.execute(
          `INSERT INTO user_identities (id, user_id, provider, provider_user_id, email, created_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            `id_${Date.now()}_${randomBytes(4).toString('hex')}`,
            userId,
            oauthProfile.provider,
            oauthProfile.providerUserId,
            oauthProfile.email,
            now
          ]
        );
      }

      const token = await createSession(db, userId);
      setSessionCookie(req, res, token);
      res.redirect('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OAuth sign-in failed';
      res.redirect('/?auth_error=' + encodeURIComponent(msg));
    }
  }

  router.get('/auth/oauth/:provider/callback', (req, res) => handleOAuthCallback(req, res));
  router.post('/auth/oauth/apple/callback', (req, res) =>
    handleOAuthCallback(req, res, 'apple')
  );

  // -------------------------------------------------------------------------
  // Strict authentication boundary — everything below requires a valid session
  // -------------------------------------------------------------------------
  router.use(requireAuth);

  // Protected account endpoints
  router.get('/auth/me', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const userRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!userRow) {
        res.status(401).json({ error: 'Session user not found' });
        return;
      }
      const identities = await db.query<{ provider: string }>(
        'SELECT provider FROM user_identities WHERE user_id = $1',
        [userId]
      );
      res.json({
        user: formatUserProfile(userRow),
        providers: identities.map(i => i.provider),
        hasPassword: Boolean(userRow.password_hash)
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout-all', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      await db.execute('DELETE FROM sessions WHERE user_id = $1', [userId]);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Permanently delete the authenticated user's account and ALL their private data
  router.delete('/auth/account', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      await db.execute('DELETE FROM meal_logs WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM weight_logs WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM custom_meals WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM coach_messages WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM foods WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM user_identities WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await db.execute('DELETE FROM users WHERE id = $1', [userId]);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.put('/auth/password', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const currentTokenHash = String(res.locals.sessionTokenHash);
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');

      const pwErr = validatePasswordStrength(newPassword);
      if (pwErr) {
        res.status(400).json({ error: pwErr });
        return;
      }

      const userRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!userRow) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      if (userRow.password_hash) {
        if (!currentPassword || !verifyPassword(currentPassword, userRow.password_hash)) {
          res.status(401).json({ error: 'Current password is incorrect' });
          return;
        }
      }

      const nextHash = hashPassword(newPassword);
      const now = new Date().toISOString();
      await db.execute('UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3', [
        nextHash,
        now,
        userId
      ]);

      // Revoke every other device session on password change
      await db.execute('DELETE FROM sessions WHERE user_id = $1 AND token != $2', [
        userId,
        currentTokenHash
      ]);

      res.json({ ok: true, hasPassword: true });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 1. GET /v1/logs/daily (+ week, POST, DELETE)
  // -------------------------------------------------------------------------
  router.get('/logs/daily', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const date = getSafeDateParam(req.query.date);
      const summary = await buildDailySummary(db, userId, date);
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.get('/logs/week', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const endDateStr = getSafeDateParam(req.query.endDate);
      const days = Math.min(62, Math.max(3, Number(req.query.days) || 7));
      const user = await db.queryOne<UserRow>('SELECT target_kcal FROM users WHERE id = $1', [
        userId
      ]);
      const targetKcal = Number(user?.target_kcal ?? 2050);

      const dates: string[] = [];
      const end = new Date(`${endDateStr}T12:00:00Z`);
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(end.getTime() - i * 86400_000);
        dates.push(d.toISOString().slice(0, 10));
      }

      const startDateStr = dates[0];
      const rows = await db.query<{
        log_date: string;
        total_kcal: number | string;
        meal_count: number | string;
      }>(
        `SELECT log_date, SUM(kcal) AS total_kcal, COUNT(*) AS meal_count
         FROM meal_logs
         WHERE user_id = $1 AND log_date >= $2 AND log_date <= $3
         GROUP BY log_date`,
        [userId, startDateStr, endDateStr]
      );

      const byDate = new Map<string, { kcal: number; count: number }>();
      for (const r of rows) {
        byDate.set(r.log_date, {
          kcal: Math.round(Number(r.total_kcal ?? 0)),
          count: Number(r.meal_count ?? 0)
        });
      }

      res.json({
        endDate: endDateStr,
        targetKcal,
        days: dates.map(date => {
          const entry = byDate.get(date);
          const kcal = entry?.kcal ?? 0;
          const mealCount = entry?.count ?? 0;
          const pct = Math.min(100, Math.round((kcal / Math.max(1, targetKcal)) * 100));
          return { date, kcal, targetKcal, pct, mealCount };
        })
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logs/daily', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const body = req.body ?? {};
      const date = getSafeDateParam(body.logDate);
      const now = new Date();
      const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const id = `m_${Date.now()}_${randomBytes(3).toString('hex')}`;

      const name = sanitizeText(body.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Meal name is required' });
        return;
      }

      await db.execute(
        `INSERT INTO meal_logs (
          id, user_id, log_date, time, meal_type, name, art, source,
          grams, kcal, protein, carbs, fat, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          id,
          userId,
          date,
          sanitizeText(body.time || defaultTime, 10),
          sanitizeText(body.mealType || 'Meal', 30),
          name,
          sanitizeText(body.art || 'ph-bowl-food', 40),
          sanitizeText(body.source || 'VERIFIED DB', 30),
          clampNum(body.grams, 0, 10000, 100),
          Math.round(clampNum(body.kcal, 0, 20000, 0)),
          Math.round(clampNum(body.p ?? body.protein, 0, 1000, 0) * 10) / 10,
          Math.round(clampNum(body.c ?? body.carbs, 0, 2000, 0) * 10) / 10,
          Math.round(clampNum(body.f ?? body.fat, 0, 1000, 0) * 10) / 10,
          now.toISOString()
        ]
      );

      const summary = await buildDailySummary(db, userId, date);
      res.status(201).json({ loggedId: id, ...summary });
    } catch (err) {
      next(err);
    }
  });

  router.put('/logs/daily/:id', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const id = sanitizeText(req.params.id, 80);
      const existing = await db.queryOne<{
        id: string;
        log_date: string;
        name: string;
        grams: number;
        kcal: number;
        protein: number;
        carbs: number;
        fat: number;
      }>(
        'SELECT id, log_date, name, grams, kcal, protein, carbs, fat FROM meal_logs WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      if (!existing) {
        res.status(404).json({ error: 'Meal entry not found' });
        return;
      }

      const name = sanitizeText(req.body?.name ?? existing.name, 120) || existing.name;
      const grams = Math.max(1, Math.min(5000, Number(req.body?.grams ?? existing.grams) || existing.grams));
      const kcal = Math.max(0, Math.min(10000, Math.round(Number(req.body?.kcal ?? existing.kcal) || 0)));
      const p = Math.max(0, Math.min(1000, Math.round((Number(req.body?.p ?? req.body?.protein ?? existing.protein) || 0) * 10) / 10));
      const c = Math.max(0, Math.min(1000, Math.round((Number(req.body?.c ?? req.body?.carbs ?? existing.carbs) || 0) * 10) / 10));
      const f = Math.max(0, Math.min(1000, Math.round((Number(req.body?.f ?? req.body?.fat ?? existing.fat) || 0) * 10) / 10));

      await db.execute(
        'UPDATE meal_logs SET name = $1, grams = $2, kcal = $3, protein = $4, carbs = $5, fat = $6 WHERE id = $7 AND user_id = $8',
        [name, grams, kcal, p, c, f, id, userId]
      );

      const date = getSafeDateParam(req.query.date || req.body?.logDate || existing.log_date);
      const summary = await buildDailySummary(db, userId, date);
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/logs/daily/:id', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const date = getSafeDateParam(req.query.date);
      await db.execute('DELETE FROM meal_logs WHERE id = $1 AND user_id = $2', [
        sanitizeText(req.params.id, 80),
        userId
      ]);
      const summary = await buildDailySummary(db, userId, date);
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 2. POST /v1/vision/analyze-meal
  // -------------------------------------------------------------------------
  router.post('/vision/analyze-meal', async (req, res, next) => {
    try {
      const { imageBase64, filename, preset, hint } = req.body ?? {};
      const analysis = await analyzeMealVision({
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined,
        filename: sanitizeText(filename, 120),
        preset: sanitizeText(preset, 40),
        hint: sanitizeText(hint, 240)
      });
      res.json(analysis);
    } catch (err) {
      next(err);
    }
  });

  // Read nutrition facts label photo with Gemini Vision
  router.post('/vision/analyze-label', async (req, res, next) => {
    try {
      const { imageBase64 } = req.body ?? {};
      const result = await analyzeNutritionLabel({
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Save a user-scanned barcode product so future barcode scans find it immediately
  router.post('/foods/barcode', async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const upc = String(b.upc || '').trim();
      if (!/^\d{6,14}$/.test(upc)) {
        res.status(400).json({ error: 'Invalid barcode format. Enter 6 to 14 digits.' });
        return;
      }
      const name = sanitizeText(b.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Product name is required' });
        return;
      }
      const brand = sanitizeText(b.brand, 60) || 'Custom';
      const servingGrams = Math.max(1, Math.round(clampNum(b.servingGrams, 1, 5000, 100)));
      const servingSize = sanitizeText(b.servingSize, 40) || `${servingGrams}g`;
      const kcal = Math.round(clampNum(b.kcal, 0, 5000, 0));
      const p = Math.round(clampNum(b.p, 0, 500, 0) * 10) / 10;
      const c = Math.round(clampNum(b.c, 0, 500, 0) * 10) / 10;
      const f = Math.round(clampNum(b.f, 0, 500, 0) * 10) / 10;
      const fiber = Math.round(clampNum(b.fiber, 0, 200, 0) * 10) / 10;
      const sugar = Math.round(clampNum(b.sugar, 0, 500, 0) * 10) / 10;
      const sodium = Math.round(clampNum(b.sodium, 0, 20000, 0));
      const id = `bc_${upc}`;

      const existing = await db.queryOne<{ id: string }>('SELECT id FROM foods WHERE upc = $1', [upc]);
      if (existing) {
        await db.execute(
          `UPDATE foods SET name=$1, brand=$2, serving=$3, serving_grams=$4,
           kcal=$5, protein=$6, carbs=$7, fat=$8, fiber=$9, sugar=$10, sodium=$11
           WHERE upc=$12`,
          [name, brand, servingSize, servingGrams, kcal, p, c, f, fiber, sugar, sodium, upc]
        );
      } else {
        await db.execute(
          `INSERT INTO foods (
            id, name, art, brand, category, serving, serving_grams,
            kcal, protein, carbs, fat, fiber, potassium, iron, verified,
            upc, nutri_grade, sugar, sodium, created_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
          [
            id,
            name,
            'ph-package',
            brand,
            'Verified DB',
            servingSize,
            servingGrams,
            kcal,
            p,
            c,
            f,
            fiber,
            0,
            0,
            1,
            upc,
            'B',
            sugar,
            sodium,
            new Date().toISOString()
          ]
        );
      }

      res.status(201).json({
        upc,
        brand,
        name,
        art: 'ph-package',
        servingSize,
        servingGrams,
        nutriGrade: 'B',
        kcal,
        p,
        c,
        f,
        fiber,
        sugar,
        sodium
      });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 3. GET /v1/foods/barcode/:upc (strict numeric UPC validation against SSRF)
  // -------------------------------------------------------------------------
  router.get('/foods/barcode/:upc', async (req, res, next) => {
    try {
      const upc = String(req.params.upc || '').trim();
      if (!/^\d{6,14}$/.test(upc)) {
        res.status(400).json({ error: 'Invalid barcode format. Enter 6 to 14 digits.' });
        return;
      }

      const row = await db.queryOne<FoodRow>('SELECT * FROM foods WHERE upc = $1', [upc]);
      if (row) {
        const formatted = formatFood(row);
        res.json({
          upc,
          brand: formatted.brand,
          name: formatted.name,
          art: formatted.art,
          servingSize: formatted.serving,
          servingGrams: formatted.servingGrams,
          nutriGrade: formatted.nutriGrade,
          kcal: formatted.kcal,
          p: formatted.p,
          c: formatted.c,
          f: formatted.f,
          fiber: formatted.fiber,
          sugar: formatted.sugar,
          sodium: formatted.sodium
        });
        return;
      }

      // Live fallback lookup via OpenFoodFacts API for real grocery barcodes
      try {
        const offRes = await fetch(
          `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(upc)}.json`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (offRes.ok) {
          const offData = (await offRes.json()) as {
            status?: number;
            product?: {
              product_name?: string;
              brands?: string;
              serving_size?: string;
              serving_quantity?: number;
              nutriscore_grade?: string;
              nutriments?: Record<string, number>;
            };
          };
          const p = offData.product;
          if (offData.status === 1 && p?.product_name) {
            const n = p.nutriments || {};
            const servingGrams = Math.round(clampNum(p.serving_quantity, 1, 5000, 100));
            const kcal100 = clampNum(n['energy-kcal_100g'] ?? n['energy-kcal'], 0, 1200, 0);
            const p100 = clampNum(n.proteins_100g ?? n.proteins, 0, 100, 0);
            const c100 = clampNum(n.carbohydrates_100g ?? n.carbohydrates, 0, 100, 0);
            const f100 = clampNum(n.fat_100g ?? n.fat, 0, 100, 0);
            const fiber100 = clampNum(n.fiber_100g ?? n.fiber, 0, 100, 0);
            const sugar100 = clampNum(n.sugars_100g ?? n.sugars, 0, 100, 0);
            const sodium100 = clampNum(n.sodium_100g, 0, 100, 0) * 1000;
            const factor = servingGrams / 100;
            const nutriGrade = String(p.nutriscore_grade || 'B').toUpperCase().slice(0, 1);

            const newFood = {
              id: `bc_${upc}`,
              name: sanitizeText(p.product_name, 120),
              art: 'ph-package',
              brand: sanitizeText((p.brands || 'OPEN FOOD FACTS').split(',')[0].toUpperCase(), 60),
              category: 'Verified DB',
              serving: sanitizeText(p.serving_size || `${servingGrams}g`, 40),
              servingGrams,
              kcal: Math.round(kcal100 * factor),
              p: Math.round(p100 * factor * 10) / 10,
              c: Math.round(c100 * factor * 10) / 10,
              f: Math.round(f100 * factor * 10) / 10,
              fiber: Math.round(fiber100 * factor * 10) / 10,
              sugar: Math.round(sugar100 * factor * 10) / 10,
              sodium: Math.round(sodium100 * factor),
              nutriGrade
            };

            await db
              .execute(
                `INSERT INTO foods (
                  id, name, art, brand, category, serving, serving_grams,
                  kcal, protein, carbs, fat, fiber, potassium, iron, verified,
                  upc, nutri_grade, sugar, sodium, created_at
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
                [
                  newFood.id,
                  newFood.name,
                  newFood.art,
                  newFood.brand,
                  newFood.category,
                  newFood.serving,
                  newFood.servingGrams,
                  newFood.kcal,
                  newFood.p,
                  newFood.c,
                  newFood.f,
                  newFood.fiber,
                  0,
                  0,
                  1,
                  upc,
                  newFood.nutriGrade,
                  newFood.sugar,
                  newFood.sodium,
                  new Date().toISOString()
                ]
              )
              .catch(() => {});

            res.json({
              upc,
              brand: newFood.brand,
              name: newFood.name,
              art: newFood.art,
              servingSize: newFood.serving,
              servingGrams: newFood.servingGrams,
              nutriGrade: newFood.nutriGrade,
              kcal: newFood.kcal,
              p: newFood.p,
              c: newFood.c,
              f: newFood.f,
              fiber: newFood.fiber,
              sugar: newFood.sugar,
              sodium: newFood.sodium
            });
            return;
          }
        }
      } catch {
        // Offline or OpenFoodFacts timeout — fall through to 404
      }

      const samples = await db.query<{ upc: string; name: string }>(
        'SELECT upc, name FROM foods WHERE upc IS NOT NULL LIMIT 10'
      );
      res.status(404).json({
        error: `No product found for UPC ${upc}`,
        upc,
        availableSampleUpcs: samples
      });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 4. GET /v1/foods/search (user-scoped Custom foods)
  // -------------------------------------------------------------------------
  router.get('/foods/search', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const q = sanitizeText(req.query.q, 100);
      const tab = sanitizeText(req.query.tab || 'All', 30);

      const countRow = await db.queryOne<{ cnt: number | string }>(
        'SELECT COUNT(*) AS cnt FROM foods WHERE verified = 1'
      );
      const verifiedCount = Number(countRow?.cnt ?? 0);

      // Recent tab reflects ONLY meals the authenticated user has actually logged
      if (tab === 'Recent') {
        const recentRows = await db.query<MealRow>(
          `SELECT * FROM meal_logs
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 40`,
          [userId]
        );
        const seen = new Set<string>();
        const recentItems = recentRows
          .filter(m => {
            const key = m.name.trim().toLowerCase();
            if (seen.has(key)) return false;
            if (q && !key.includes(q.toLowerCase())) return false;
            seen.add(key);
            return true;
          })
          .map(m => ({
            id: `recent_${m.id}`,
            name: m.name,
            art: m.art,
            brand: m.source,
            category: 'Recent',
            serving: `${Math.round(Number(m.grams))}g`,
            servingGrams: Math.round(Number(m.grams)) || 100,
            kcal: Math.round(Number(m.kcal)),
            p: Number(m.protein),
            c: Number(m.carbs),
            f: Number(m.fat),
            fiber: 0,
            potassium: 0,
            iron: 0,
            verified: m.source === 'VERIFIED DB',
            upc: null,
            nutriGrade: 'A',
            sugar: 0,
            sodium: 0
          }));

        res.json({
          query: q,
          tab,
          totalVerifiedLabel: `${verifiedCount} VERIFIED`,
          verifiedCount,
          items: recentItems
        });
        return;
      }

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (tab === 'Verified DB') {
        conditions.push('verified = 1');
      } else if (tab === 'Custom') {
        params.push(userId);
        conditions.push(`category = 'Custom' AND user_id = $${params.length}`);
      } else {
        params.push(userId);
        conditions.push(`(user_id IS NULL OR user_id = $${params.length})`);
      }

      if (q) {
        params.push(`%${q}%`);
        const pIdx = params.length;
        conditions.push(`(LOWER(name) LIKE LOWER($${pIdx}) OR LOWER(brand) LIKE LOWER($${pIdx}))`);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db.query<FoodRow>(
        `SELECT * FROM foods ${whereClause} ORDER BY verified DESC, name ASC`,
        params
      );

      let items = rows.map(formatFood);

      // Live multilingual fallback via Open Food Facts when local matches are sparse
      if (q && q.length >= 2 && tab !== 'Custom' && items.length < 4) {
        try {
          const offUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,product_name_en,brands,serving_size,nutriments,nutriscore_grade`;
          const offRes = await fetch(offUrl, {
            signal: AbortSignal.timeout(4500),
            headers: { 'User-Agent': 'NutricioApp/1.0 (https://kryo-app.onrender.com)' }
          });
          if (offRes.ok) {
            const offData = (await offRes.json()) as {
              products?: Array<{
                code?: string;
                product_name?: string;
                product_name_en?: string;
                brands?: string;
                serving_size?: string;
                nutriscore_grade?: string;
                nutriments?: Record<string, unknown>;
              }>;
            };
            const existingNames = new Set(items.map(i => i.name.toLowerCase()));
            for (const p of offData.products || []) {
              const prodName = sanitizeText(p.product_name || p.product_name_en, 100);
              if (!prodName || existingNames.has(prodName.toLowerCase())) continue;
              const n = p.nutriments || {};
              const kcal = Math.round(Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? 0));
              if (!Number.isFinite(kcal) || kcal <= 0) continue;
              existingNames.add(prodName.toLowerCase());
              items.push({
                id: `off_${p.code || prodName.slice(0, 12)}`,
                name: prodName,
                art: 'ph-package',
                brand: sanitizeText(p.brands, 40) || 'Open Food Facts',
                category: 'Verified DB',
                serving: '100g',
                servingGrams: 100,
                kcal,
                p: Math.round((Number(n.proteins_100g ?? 0) || 0) * 10) / 10,
                c: Math.round((Number(n.carbohydrates_100g ?? 0) || 0) * 10) / 10,
                f: Math.round((Number(n.fat_100g ?? 0) || 0) * 10) / 10,
                fiber: Math.round((Number(n.fiber_100g ?? 0) || 0) * 10) / 10,
                potassium: 0,
                iron: 0,
                verified: true,
                upc: typeof p.code === 'string' && /^\d{6,14}$/.test(p.code) ? p.code : null,
                nutriGrade: String(p.nutriscore_grade || 'B').toUpperCase().slice(0, 1),
                sugar: Math.round((Number(n.sugars_100g ?? 0) || 0) * 10) / 10,
                sodium: Math.round((Number(n.sodium_100g ?? 0) || 0) * 1000)
              });
            }
          }
        } catch {
          // Live Open Food Facts fallback is best-effort
        }
      }

      res.json({
        query: q,
        tab,
        totalVerifiedLabel: `${verifiedCount} VERIFIED`,
        verifiedCount,
        items
      });
    } catch (err) {
      next(err);
    }
  });

  // Real human-made recipes with real food photography (TheMealDB open API, cached 30m)
  let recipesCache: { fetchedAt: number; items: Array<Record<string, unknown>> } = {
    fetchedAt: 0,
    items: []
  };

  router.get('/recipes/recommended', async (_req, res) => {
    const nowMs = Date.now();
    if (recipesCache.items.length > 0 && nowMs - recipesCache.fetchedAt < 30 * 60_000) {
      res.json({ items: recipesCache.items });
      return;
    }

    const searches = ['chicken', 'salmon', 'beef', 'salad'];
    const collected: Array<Record<string, unknown>> = [];
    const seenIds = new Set<string>();

    await Promise.all(
      searches.map(async term => {
        try {
          const r = await fetch(
            `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
            { signal: AbortSignal.timeout(5000) }
          );
          if (!r.ok) return;
          const data = (await r.json()) as { meals?: Array<Record<string, string | null>> | null };
          for (const m of (data.meals || []).slice(0, 2)) {
            const id = m.idMeal || '';
            if (!id || seenIds.has(id) || !m.strMealThumb) continue;
            seenIds.add(id);

            const ingredients: string[] = [];
            for (let i = 1; i <= 14; i++) {
              const ing = (m[`strIngredient${i}`] || '').trim();
              const meas = (m[`strMeasure${i}`] || '').trim();
              if (ing) ingredients.push(meas ? `${meas} ${ing}` : ing);
            }

            // Practical per-serving macro estimate by category
            const cat = `${m.strCategory || ''} ${m.strMeal || ''}`.toLowerCase();
            const isSalad = /salad|vegetarian|side/.test(cat);
            const isSeafood = /seafood|salmon|fish/.test(cat);
            const isBeef = /beef|steak|lamb/.test(cat);
            const kcal = isSalad ? 320 : isSeafood ? 440 : isBeef ? 540 : 460;
            const p = isSalad ? 18 : isSeafood ? 36 : isBeef ? 42 : 40;
            const c = isSalad ? 24 : isSeafood ? 28 : isBeef ? 32 : 34;
            const f = isSalad ? 16 : isSeafood ? 20 : isBeef ? 26 : 18;

            collected.push({
              id: `mdb_${id}`,
              name: m.strMeal || 'Chef Recipe',
              category: m.strCategory || 'Main',
              area: m.strArea || 'International',
              imageUrl: m.strMealThumb,
              ingredients,
              instructions: (m.strInstructions || '').trim(),
              kcal,
              p,
              c,
              f,
              servingGrams: isSalad ? 280 : 340
            });
          }
        } catch {
          // Best-effort external recipe fetch
        }
      })
    );

    if (collected.length > 0) {
      recipesCache = { fetchedAt: nowMs, items: collected.slice(0, 8) };
    }
    res.json({ items: recipesCache.items });
  });

  // Create custom food item scoped strictly to the authenticated user
  router.post('/foods', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const b = req.body ?? {};
      const name = sanitizeText(b.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Food name is required' });
        return;
      }

      const id = `f_custom_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const servingGrams = Math.round(clampNum(b.servingGrams, 1, 5000, 100));
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, user_id, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [
          id,
          name,
          sanitizeText(b.art || 'ph-bowl-food', 40),
          sanitizeText(b.brand || 'Custom Entry', 60),
          'Custom',
          sanitizeText(b.serving || `${servingGrams}g`, 40),
          servingGrams,
          Math.round(clampNum(b.kcal, 0, 15000, 0)),
          Math.round(clampNum(b.p, 0, 1000, 0) * 10) / 10,
          Math.round(clampNum(b.c, 0, 2000, 0) * 10) / 10,
          Math.round(clampNum(b.f, 0, 1000, 0) * 10) / 10,
          Math.round(clampNum(b.fiber, 0, 500, 0) * 10) / 10,
          Math.round(clampNum(b.potassium, 0, 20000, 0)),
          Math.round(clampNum(b.iron, 0, 500, 0) * 10) / 10,
          0,
          null,
          'B',
          0,
          0,
          userId,
          now
        ]
      );

      const created = await db.queryOne<FoodRow>('SELECT * FROM foods WHERE id = $1', [id]);
      res.status(201).json(created ? formatFood(created) : { id, name });
    } catch (err) {
      next(err);
    }
  });

  // Custom meal recipes (per-user)
  router.get('/foods/custom-meals', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM custom_meals WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      res.json({
        items: rows.map(r => ({
          id: r.id,
          name: r.name,
          art: r.art,
          items: JSON.parse(String(r.items_json || '[]')),
          totalGrams: Number(r.total_grams),
          totalKcal: Number(r.total_kcal),
          totalProtein: Number(r.total_protein),
          totalCarbs: Number(r.total_carbs),
          totalFat: Number(r.total_fat)
        }))
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/foods/custom-meals', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const name = sanitizeText(req.body?.name, 120);
      const items = req.body?.items;
      const art = sanitizeText(req.body?.art || 'ph-cooking-pot', 40);

      if (!name || !Array.isArray(items) || items.length === 0 || items.length > 50) {
        res.status(400).json({ error: 'Custom meal name and 1-50 ingredients are required' });
        return;
      }

      const totals = items.reduce(
        (acc, item) => {
          acc.grams += clampNum(item.grams, 0, 5000, 0);
          acc.kcal += clampNum(item.kcal, 0, 10000, 0);
          acc.p += clampNum(item.p, 0, 1000, 0);
          acc.c += clampNum(item.c, 0, 2000, 0);
          acc.f += clampNum(item.f, 0, 1000, 0);
          return acc;
        },
        { grams: 0, kcal: 0, p: 0, c: 0, f: 0 }
      );

      const id = `cm_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const foodId = `f_custom_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO custom_meals (
          id, user_id, name, art, items_json, total_grams, total_kcal,
          total_protein, total_carbs, total_fat, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          id,
          userId,
          name,
          art,
          JSON.stringify(items),
          Math.round(totals.grams),
          Math.round(totals.kcal),
          Math.round(totals.p * 10) / 10,
          Math.round(totals.c * 10) / 10,
          Math.round(totals.f * 10) / 10,
          now
        ]
      );

      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, user_id, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [
          foodId,
          name,
          art,
          'My Recipe',
          'Custom',
          `${Math.round(totals.grams)}g`,
          Math.round(totals.grams) || 100,
          Math.round(totals.kcal),
          Math.round(totals.p * 10) / 10,
          Math.round(totals.c * 10) / 10,
          Math.round(totals.f * 10) / 10,
          2,
          250,
          1.2,
          0,
          null,
          'A',
          2,
          180,
          userId,
          now
        ]
      );

      res.status(201).json({
        id,
        foodId,
        name,
        art,
        items,
        totalGrams: Math.round(totals.grams),
        totalKcal: Math.round(totals.kcal),
        totalProtein: Math.round(totals.p * 10) / 10,
        totalCarbs: Math.round(totals.c * 10) / 10,
        totalFat: Math.round(totals.f * 10) / 10
      });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 5. POST /v1/ai/parse-natural-log & Coach Chat
  // -------------------------------------------------------------------------
  router.post('/ai/parse-natural-log', async (req, res, next) => {
    try {
      const prompt = sanitizeText(req.body?.prompt, 500);
      if (!prompt) {
        res.status(400).json({ error: 'Prompt text is required' });
        return;
      }

      const items = await parseNaturalMealDescription(prompt, db);
      const totals = items.reduce(
        (acc, item) => {
          acc.grams += item.grams;
          acc.kcal += item.kcal;
          acc.p += item.p;
          acc.c += item.c;
          acc.f += item.f;
          return acc;
        },
        { grams: 0, kcal: 0, p: 0, c: 0, f: 0 }
      );

      res.json({
        prompt,
        engine: 'KRYO NLP v3',
        items,
        totals: {
          grams: Math.round(totals.grams),
          kcal: Math.round(totals.kcal),
          p: Math.round(totals.p * 10) / 10,
          c: Math.round(totals.c * 10) / 10,
          f: Math.round(totals.f * 10) / 10
        }
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ai/settings', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const row = await db.queryOne<{
        ai_name: string | null;
        ai_style: string | null;
        ai_memory: string | null;
        ai_learn_from_chats: number | null;
        ai_goggins_theme: number | null;
      }>(
        'SELECT ai_name, ai_style, ai_memory, ai_learn_from_chats, ai_goggins_theme FROM users WHERE id = $1',
        [userId]
      );
      const style = row?.ai_style === 'Goggins' ? 'Goggins' : 'Default';
      res.json({
        name: row?.ai_name?.trim() || 'AI Coach',
        style,
        memory: row?.ai_memory || '',
        learnFromChats:
          row?.ai_learn_from_chats === undefined || row?.ai_learn_from_chats === null
            ? true
            : Boolean(row.ai_learn_from_chats),
        gogginsTheme:
          row?.ai_goggins_theme === undefined || row?.ai_goggins_theme === null
            ? true
            : Boolean(row.ai_goggins_theme)
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/ai/settings', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const name = sanitizeText(req.body?.name, 40) || 'AI Coach';
      const style = req.body?.style === 'Goggins' ? 'Goggins' : 'Default';
      const memory = sanitizeText(req.body?.memory ?? '', 600);
      const learnFromChats =
        typeof req.body?.learnFromChats === 'boolean' ? req.body.learnFromChats : true;
      const gogginsTheme =
        typeof req.body?.gogginsTheme === 'boolean' ? req.body.gogginsTheme : true;

      await db.execute(
        `UPDATE users SET ai_name = $1, ai_style = $2, ai_memory = $3, ai_learn_from_chats = $4, ai_goggins_theme = $5 WHERE id = $6`,
        [name, style, memory, learnFromChats ? 1 : 0, gogginsTheme ? 1 : 0, userId]
      );

      res.json({ name, style, memory, learnFromChats, gogginsTheme });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ai/coach-chat', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const messages = await db.query<{ id: string; role: string; text: string; created_at: string }>(
        'SELECT id, role, text, created_at FROM coach_messages WHERE user_id = $1 ORDER BY created_at ASC, id ASC',
        [userId]
      );
      res.json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/ai/coach-chat', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const message = sanitizeText(req.body?.message, 1000);
      if (!message) {
        res.status(400).json({ error: 'Message text is required' });
        return;
      }

      const date = getSafeDateParam(req.body?.date);
      const summary = await buildDailySummary(db, userId, date);

      const prefs = await db.queryOne<{
        name: string | null;
        age: number | null;
        height_cm: number | null;
        weight_kg: number | null;
        target_weight_kg: number | null;
        activity_level: string | null;
        goal_strategy: string | null;
        target_kcal: number | null;
        ai_name: string | null;
        ai_style: string | null;
        ai_memory: string | null;
        ai_learn_from_chats: number | null;
      }>(
        'SELECT name, age, height_cm, weight_kg, target_weight_kg, activity_level, goal_strategy, target_kcal, ai_name, ai_style, ai_memory, ai_learn_from_chats FROM users WHERE id = $1',
        [userId]
      );

      const learnEnabled =
        prefs?.ai_learn_from_chats === undefined || prefs?.ai_learn_from_chats === null
          ? true
          : Boolean(prefs.ai_learn_from_chats);
      let memory = (prefs?.ai_memory || '').trim();
      let learnedNote = '';

      if (learnEnabled) {
        const match = message.match(
          /\b(i\s+(?:don't\s+like|hate|love|prefer|am\s+allergic\s+to|can't\s+eat|avoid|am\s+vegan|am\s+vegetarian|do\s+keto)[^.!?]{0,80})/i
        );
        if (match) {
          const note = sanitizeText(match[1], 90);
          if (note && !memory.toLowerCase().includes(note.toLowerCase())) {
            const combined = memory ? `${memory} · ${note}` : note;
            memory = combined.slice(-600);
            learnedNote = note;
            await db.execute('UPDATE users SET ai_memory = $1 WHERE id = $2', [memory, userId]);
          }
        }
      }

      const userMsgId = `cm_${Date.now()}_u_${randomBytes(2).toString('hex')}`;
      const nowUser = new Date().toISOString();
      await db.execute(
        'INSERT INTO coach_messages (id, user_id, role, text, created_at) VALUES ($1,$2,$3,$4,$5)',
        [userMsgId, userId, 'user', message, nowUser]
      );

      const recentHistory = await db.query<{ role: string; text: string }>(
        'SELECT role, text FROM coach_messages WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 10',
        [userId]
      );
      recentHistory.reverse();

      const style = prefs?.ai_style || 'Default';
      let replyText = await generateCoachReply(message, summary.remaining, db, {
        aiName: prefs?.ai_name || 'Nutricio AI',
        style,
        memory,
        userProfile: prefs
          ? {
              name: prefs.name || undefined,
              age: Number(prefs.age) || undefined,
              heightCm: Number(prefs.height_cm) || undefined,
              weightKg: Number(prefs.weight_kg) || undefined,
              targetWeightKg: Number(prefs.target_weight_kg) || undefined,
              activityLevel: prefs.activity_level || undefined,
              goalStrategy: prefs.goal_strategy || undefined,
              targetKcal: Number(prefs.target_kcal) || undefined
            }
          : undefined,
        history: recentHistory
      });
      if (style === 'Goggins' && !process.env.GEMINI_API_KEY?.trim()) {
        replyText = `Stay hard. ${replyText}`;
      }
      if (learnedNote) {
        replyText = `Got it — I'll remember: "${learnedNote}". ${replyText}`;
      }

      const botMsgId = `cm_${Date.now()}_a_${randomBytes(2).toString('hex')}`;
      const nowBot = new Date(Date.now() + 5).toISOString();
      await db.execute(
        'INSERT INTO coach_messages (id, user_id, role, text, created_at) VALUES ($1,$2,$3,$4,$5)',
        [botMsgId, userId, 'assistant', replyText, nowBot]
      );

      const messages = await db.query<{ id: string; role: string; text: string; created_at: string }>(
        'SELECT id, role, text, created_at FROM coach_messages WHERE user_id = $1 ORDER BY created_at ASC, id ASC',
        [userId]
      );

      res.json({ reply: replyText, messages, remaining: summary.remaining, memory });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/ai/coach-chat', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      await db.execute('DELETE FROM coach_messages WHERE user_id = $1', [userId]);
      res.json({ messages: [] });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // Support / Bug Report Tickets (strictly per-user read access)
  // -------------------------------------------------------------------------
  const ALLOWED_TICKET_CATEGORIES = new Set([
    'Bug Report',
    'Feature Request',
    'Food Data',
    'Account',
    'Other'
  ]);

  const supportLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    keyPrefix: 'support',
    message: 'Too many support requests. Please wait a minute.'
  });

  // Never cache private support tickets or messages in shared proxies/browsers
  router.use('/support', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    next();
  });

  const isAdminEmail = (email?: string | null): boolean => {
    const adminEnv = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    return Boolean(adminEnv && email && email.trim().toLowerCase() === adminEnv);
  };

  router.get('/support/tickets', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const me = await db.queryOne<{ email: string | null }>(
        'SELECT email FROM users WHERE id = $1',
        [userId]
      );
      const rows = await db.query<{
        id: string;
        category: string;
        message: string;
        app_version: string | null;
        status: string;
        admin_reply: string | null;
        replied_at: string | null;
        created_at: string;
      }>(
        'SELECT id, category, message, app_version, status, admin_reply, replied_at, created_at FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
        [userId]
      );
      res.json({
        isAdmin: isAdminEmail(me?.email),
        items: rows.map(r => ({
          id: r.id,
          category: r.category,
          message: r.message,
          appVersion: r.app_version || '',
          status: r.status || 'open',
          adminReply: r.admin_reply || null,
          repliedAt: r.replied_at || null,
          createdAt: r.created_at
        }))
      });
    } catch (err) {
      next(err);
    }
  });

  // Admin-only: list all support tickets across users
  router.get('/support/admin/tickets', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const me = await db.queryOne<{ email: string | null }>(
        'SELECT email FROM users WHERE id = $1',
        [userId]
      );
      if (!isAdminEmail(me?.email)) {
        res.status(403).json({ error: 'Admin access required' });
        return;
      }
      const rows = await db.query<{
        id: string;
        user_name: string | null;
        user_email: string | null;
        category: string;
        message: string;
        app_version: string | null;
        device_info: string | null;
        status: string;
        admin_reply: string | null;
        replied_at: string | null;
        created_at: string;
      }>(
        'SELECT id, user_name, user_email, category, message, app_version, device_info, status, admin_reply, replied_at, created_at FROM support_tickets ORDER BY created_at DESC LIMIT 100'
      );
      res.json({
        items: rows.map(r => ({
          id: r.id,
          userName: r.user_name || 'User',
          userEmail: r.user_email || '',
          category: r.category,
          message: r.message,
          appVersion: r.app_version || '',
          deviceInfo: r.device_info || '',
          status: r.status || 'open',
          adminReply: r.admin_reply || null,
          repliedAt: r.replied_at || null,
          createdAt: r.created_at
        }))
      });
    } catch (err) {
      next(err);
    }
  });

  // Admin-only: reply to a support ticket & update status
  router.put('/support/admin/tickets/:id', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const me = await db.queryOne<{ email: string | null }>(
        'SELECT email FROM users WHERE id = $1',
        [userId]
      );
      if (!isAdminEmail(me?.email)) {
        res.status(403).json({ error: 'Admin access required' });
        return;
      }
      const id = sanitizeText(req.params.id, 60);
      const reply = sanitizeText(req.body?.reply, 1500);
      const rawStatus = sanitizeText(req.body?.status, 20).toLowerCase();
      const status =
        rawStatus === 'resolved' || rawStatus === 'open' || rawStatus === 'answered'
          ? rawStatus
          : reply
            ? 'answered'
            : 'open';
      const repliedAt = reply ? new Date().toISOString() : null;

      await db.execute(
        'UPDATE support_tickets SET admin_reply = $1, replied_at = $2, status = $3 WHERE id = $4',
        [reply || null, repliedAt, status, id]
      );
      if (reply) {
        const msgId = `sm_${Date.now()}_${randomBytes(3).toString('hex')}`;
        await db.execute(
          'INSERT INTO support_messages (id, ticket_id, sender_role, sender_name, text, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
          [msgId, id, 'admin', 'Support', reply, repliedAt || new Date().toISOString()]
        );
      }
      res.json({ ok: true, id, status, adminReply: reply || null, repliedAt });
    } catch (err) {
      next(err);
    }
  });

  // Delete a support ticket & its chat messages (owner OR admin)
  router.delete('/support/tickets/:id', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const id = sanitizeText(req.params.id, 60);
      const me = await db.queryOne<{ email: string | null }>(
        'SELECT email FROM users WHERE id = $1',
        [userId]
      );
      const ticket = await db.queryOne<{ id: string; user_id: string }>(
        'SELECT id, user_id FROM support_tickets WHERE id = $1',
        [id]
      );
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      if (ticket.user_id !== userId && !isAdminEmail(me?.email)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      await db.execute('DELETE FROM support_messages WHERE ticket_id = $1', [id]);
      await db.execute('DELETE FROM support_tickets WHERE id = $1', [id]);
      res.json({ ok: true, id });
    } catch (err) {
      next(err);
    }
  });

  // Get chat thread messages for a ticket (owner OR admin)
  router.get('/support/tickets/:id/messages', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const id = sanitizeText(req.params.id, 60);
      const me = await db.queryOne<{ email: string | null }>(
        'SELECT email FROM users WHERE id = $1',
        [userId]
      );
      const ticket = await db.queryOne<{
        id: string;
        user_id: string;
        user_name: string | null;
        message: string;
        admin_reply: string | null;
        replied_at: string | null;
        created_at: string;
      }>(
        'SELECT id, user_id, user_name, message, admin_reply, replied_at, created_at FROM support_tickets WHERE id = $1',
        [id]
      );
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      if (ticket.user_id !== userId && !isAdminEmail(me?.email)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      let rows = await db.query<{
        id: string;
        sender_role: string;
        sender_name: string | null;
        text: string;
        created_at: string;
      }>(
        'SELECT id, sender_role, sender_name, text, created_at FROM support_messages WHERE ticket_id = $1 ORDER BY created_at ASC, id ASC',
        [id]
      );

      // Seed legacy tickets that existed before support_messages table
      if (rows.length === 0) {
        const seedMsgs: Array<{ id: string; role: string; name: string; text: string; created_at: string }> = [
          {
            id: `legacy_u_${ticket.id}`,
            role: 'user',
            name: ticket.user_name || 'User',
            text: ticket.message,
            created_at: ticket.created_at
          }
        ];
        if (ticket.admin_reply) {
          seedMsgs.push({
            id: `legacy_a_${ticket.id}`,
            role: 'admin',
            name: 'Support',
            text: ticket.admin_reply,
            created_at: ticket.replied_at || ticket.created_at
          });
        }
        rows = seedMsgs.map(m => ({
          id: m.id,
          sender_role: m.role,
          sender_name: m.name,
          text: m.text,
          created_at: m.created_at
        }));
      }

      res.json({
        items: rows.map(r => ({
          id: r.id,
          senderRole: r.sender_role === 'admin' ? 'admin' : 'user',
          senderName: r.sender_name || (r.sender_role === 'admin' ? 'Support' : 'User'),
          text: r.text,
          createdAt: r.created_at
        }))
      });
    } catch (err) {
      next(err);
    }
  });

  // Post a message in a support chat thread (owner OR admin)
  router.post('/support/tickets/:id/messages', supportLimiter, async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const id = sanitizeText(req.params.id, 60);
      const text = sanitizeText(req.body?.text, 1500);
      if (!text) {
        res.status(400).json({ error: 'Message text is required' });
        return;
      }
      const me = await db.queryOne<{ name: string | null; email: string | null }>(
        'SELECT name, email FROM users WHERE id = $1',
        [userId]
      );
      const ticket = await db.queryOne<{ id: string; user_id: string }>(
        'SELECT id, user_id FROM support_tickets WHERE id = $1',
        [id]
      );
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      const isAdmin = isAdminEmail(me?.email);
      if (ticket.user_id !== userId && !isAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const role = isAdmin && ticket.user_id !== userId ? 'admin' : isAdmin && req.body?.asAdmin ? 'admin' : 'user';
      const senderName = role === 'admin' ? 'Support' : me?.name || 'User';
      const msgId = `sm_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();

      await db.execute(
        'INSERT INTO support_messages (id, ticket_id, sender_role, sender_name, text, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [msgId, id, role, senderName, text, createdAt]
      );

      if (role === 'admin') {
        await db.execute(
          'UPDATE support_tickets SET admin_reply = $1, replied_at = $2, status = $3 WHERE id = $4',
          [text, createdAt, 'answered', id]
        );
        sendPushToUser(db, ticket.user_id, {
          title: 'Support replied to your ticket',
          body: text.slice(0, 120),
          tag: `support-${id}`,
          url: '/'
        }).catch(() => {});
      } else {
        await db.execute('UPDATE support_tickets SET status = $1 WHERE id = $2', ['open', id]);
        sendPushToAdmins(db, {
          title: `New message from ${senderName}`,
          body: text.slice(0, 120),
          tag: `support-${id}`,
          url: '/'
        }).catch(() => {});
      }

      res.status(201).json({
        item: { id: msgId, senderRole: role, senderName, text, createdAt },
        status: role === 'admin' ? 'answered' : 'open'
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/support/tickets', supportLimiter, async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const b = req.body ?? {};
      const rawCat = sanitizeText(b.category, 40) || 'Bug Report';
      const category = ALLOWED_TICKET_CATEGORIES.has(rawCat) ? rawCat : 'Other';
      const message = sanitizeText(b.message, 1500);
      if (!message || message.length < 5) {
        res.status(400).json({ error: 'Please describe the issue (at least 5 characters).' });
        return;
      }
      const appVersion = sanitizeText(b.appVersion, 20);
      const deviceInfo = sanitizeText(b.deviceInfo, 240);

      const user = await db.queryOne<{ name: string | null; email: string | null }>(
        'SELECT name, email FROM users WHERE id = $1',
        [userId]
      );
      const id = `tk_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();

      await db.execute(
        `INSERT INTO support_tickets (
          id, user_id, user_email, user_name, category, message, app_version, device_info, status, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          id,
          userId,
          user?.email || null,
          user?.name || null,
          category,
          message,
          appVersion || null,
          deviceInfo || null,
          'open',
          createdAt
        ]
      );

      // Safe server log for admin visibility in Render Logs (no secrets)
      console.log(`[Support] new ticket id=${id} category="${category}" version=${appVersion || 'n/a'}`);

      // Push notification to admins even when the app is closed
      sendPushToAdmins(db, {
        title: `New ${category} ticket`,
        body: `${user?.name || 'User'}: ${message.slice(0, 100)}`,
        tag: `support-${id}`,
        url: '/'
      }).catch(() => {});

      // Optional instant Discord webhook ping (never logs webhook URL)
      const webhookUrl = (process.env.SUPPORT_DISCORD_WEBHOOK || '').trim();
      if (webhookUrl && webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
        fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            embeds: [
              {
                title: `New Support Ticket: ${category}`,
                description: message.slice(0, 1200),
                color: 0x2563eb,
                fields: [
                  { name: 'User', value: `${user?.name || 'User'} (${user?.email || 'no email'})`, inline: true },
                  { name: 'Version', value: appVersion ? `v${appVersion}` : 'n/a', inline: true }
                ],
                footer: { text: `Ticket ${id}` },
                timestamp: createdAt
              }
            ]
          })
        }).catch(() => {});
      }

      res.status(201).json({
        item: {
          id,
          category,
          message,
          appVersion,
          status: 'open',
          adminReply: null,
          repliedAt: null,
          createdAt
        }
      });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // Web Push Notifications & Meal Reminder Scheduler
  // -------------------------------------------------------------------------
  router.get('/push/public-key', (_req, res) => {
    res.json({ configured: isPushConfigured(), publicKey: getVapidPublicKey() });
  });

  router.post('/push/subscribe', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const sub = req.body?.subscription;
      const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
      const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
      const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';
      if (!endpoint || !endpoint.startsWith('https://') || !p256dh || !auth) {
        res.status(400).json({ error: 'Invalid push subscription' });
        return;
      }
      const now = new Date().toISOString();
      const existing = await db.queryOne<{ id: string }>(
        'SELECT id FROM push_subscriptions WHERE endpoint = $1',
        [endpoint]
      );
      if (existing) {
        await db.execute(
          'UPDATE push_subscriptions SET user_id = $1, p256dh = $2, auth = $3, updated_at = $4 WHERE id = $5',
          [userId, p256dh, auth, now, existing.id]
        );
      } else {
        const id = `ps_${Date.now()}_${randomBytes(3).toString('hex')}`;
        await db.execute(
          'INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [id, userId, endpoint, p256dh, auth, now, now]
        );
      }
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/push/unsubscribe', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
      if (endpoint) {
        await db.execute(
          'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
          [userId, endpoint]
        );
      } else {
        await db.execute('DELETE FROM push_subscriptions WHERE user_id = $1', [userId]);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/push/preferences', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const row = await db.queryOne<{
        support_alerts: number;
        meal_reminders_enabled: number;
        reminders_json: string;
        timezone: string;
      }>(
        'SELECT support_alerts, meal_reminders_enabled, reminders_json, timezone FROM notification_prefs WHERE user_id = $1',
        [userId]
      );
      if (!row) {
        res.json({
          supportAlerts: true,
          mealRemindersEnabled: true,
          reminders: DEFAULT_MEAL_REMINDERS,
          timezone: 'UTC'
        });
        return;
      }
      let reminders = DEFAULT_MEAL_REMINDERS;
      try {
        reminders = sanitizeReminders(JSON.parse(row.reminders_json));
      } catch {
        reminders = DEFAULT_MEAL_REMINDERS;
      }
      res.json({
        supportAlerts: Boolean(row.support_alerts),
        mealRemindersEnabled: Boolean(row.meal_reminders_enabled),
        reminders,
        timezone: row.timezone || 'UTC'
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/push/preferences', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const b = req.body ?? {};
      const supportAlerts = b.supportAlerts === false ? 0 : 1;
      const mealRemindersEnabled = b.mealRemindersEnabled === false ? 0 : 1;
      const reminders = sanitizeReminders(b.reminders);
      const timezone =
        typeof b.timezone === 'string' && b.timezone.trim().length <= 64
          ? b.timezone.trim()
          : 'UTC';
      const now = new Date().toISOString();

      const existing = await db.queryOne<{ user_id: string }>(
        'SELECT user_id FROM notification_prefs WHERE user_id = $1',
        [userId]
      );
      if (existing) {
        await db.execute(
          'UPDATE notification_prefs SET support_alerts = $1, meal_reminders_enabled = $2, reminders_json = $3, timezone = $4, updated_at = $5 WHERE user_id = $6',
          [supportAlerts, mealRemindersEnabled, JSON.stringify(reminders), timezone, now, userId]
        );
      } else {
        await db.execute(
          'INSERT INTO notification_prefs (user_id, support_alerts, meal_reminders_enabled, reminders_json, timezone, updated_at) VALUES ($1,$2,$3,$4,$5,$6)',
          [userId, supportAlerts, mealRemindersEnabled, JSON.stringify(reminders), timezone, now]
        );
      }

      res.json({
        supportAlerts: Boolean(supportAlerts),
        mealRemindersEnabled: Boolean(mealRemindersEnabled),
        reminders,
        timezone
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/push/test', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      if (!isPushConfigured()) {
        res.status(503).json({ error: 'Server push keys are not configured yet.' });
        return;
      }
      const sent = await sendPushToUser(db, userId, {
        title: 'Nutricio test notification',
        body: 'Background push works — you will receive reminders even when closed.',
        tag: 'nutricio-test',
        url: '/'
      });
      res.json({ ok: sent > 0, sent });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 6. GET /v1/analytics/expenditure (+ weigh-in & weekly check-in)
  // -------------------------------------------------------------------------
  router.get('/analytics/expenditure', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const range = sanitizeText(req.query.range || '30d', 10);
      const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      const goal = sanitizeText(req.query.goal || user?.goal_strategy || 'Cut (-0.5 kg/wk)', 40);

      const weightRows = await db.query<{
        id: string;
        log_date: string;
        scale_weight_kg: number;
        trend_weight_kg: number;
        expenditure_kcal: number;
      }>(
        'SELECT id, log_date, scale_weight_kg, trend_weight_kg, expenditure_kcal FROM weight_logs WHERE user_id = $1 ORDER BY log_date ASC',
        [userId]
      );

      const latest = weightRows[weightRows.length - 1];
      const first = weightRows[0];
      const tdeeKcal = Number(latest?.expenditure_kcal ?? user?.tdee_kcal ?? 2400);
      const trendWeightKg = Number(latest?.trend_weight_kg ?? user?.weight_kg ?? 75);
      const scaleWeightKg = Number(latest?.scale_weight_kg ?? user?.weight_kg ?? 75);
      const weightDeltaKg =
        first && latest
          ? Math.round((Number(latest.trend_weight_kg) - Number(first.trend_weight_kg)) * 10) / 10
          : 0;

      const weeklySource = weightRows.slice(-4);
      const maxExp = Math.max(...weeklySource.map(w => Number(w.expenditure_kcal)), tdeeKcal);
      const weeklyBars = weeklySource.map((w, idx) => ({
        day: `W${idx + 1}`,
        date: w.log_date,
        val: Number(w.expenditure_kcal),
        pct: Math.max(45, Math.round((Number(w.expenditure_kcal) / Math.max(1, maxExp)) * 95))
      }));

      const goalOffset = goal.includes('Cut') ? -490 : goal.includes('Bulk') ? 260 : 0;

      res.json({
        range,
        goal,
        tdeeKcal,
        tdeeDelta: 65,
        recommendedDailyKcal: tdeeKcal + goalOffset,
        trendWeightKg,
        scaleWeightKg,
        weightDeltaKg,
        weeklyBars,
        weightHistory: weightRows.map(w => ({
          date: w.log_date,
          scaleWeightKg: Number(w.scale_weight_kg),
          trendWeightKg: Number(w.trend_weight_kg),
          expenditureKcal: Number(w.expenditure_kcal)
        })),
        checkIn: {
          date: 'Weekly',
          deltaKcal: 65,
          carbsDeltaGrams: 16,
          message: `Expenditure trend supports +65 kcal/day (+16g carbs) for ${goal}.`
        }
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/analytics/weigh-in', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const scaleWeightKg = Number(req.body?.scaleWeightKg);
      if (!Number.isFinite(scaleWeightKg) || scaleWeightKg < 20 || scaleWeightKg > 400) {
        res.status(400).json({ error: 'Valid scaleWeightKg (20-400) is required' });
        return;
      }

      const prev = await db.queryOne<{ trend_weight_kg: number; expenditure_kcal: number }>(
        'SELECT trend_weight_kg, expenditure_kcal FROM weight_logs WHERE user_id = $1 ORDER BY log_date DESC LIMIT 1',
        [userId]
      );

      const prevTrend = Number(prev?.trend_weight_kg ?? scaleWeightKg);
      const trendWeightKg = Math.round((prevTrend * 0.8 + scaleWeightKg * 0.2) * 10) / 10;
      const expenditureKcal = Number(prev?.expenditure_kcal ?? 2400);
      const today = new Date().toISOString().slice(0, 10);
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO weight_logs (
          id, user_id, log_date, scale_weight_kg, trend_weight_kg, expenditure_kcal, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`w_${Date.now()}_${randomBytes(2).toString('hex')}`, userId, today, scaleWeightKg, trendWeightKg, expenditureKcal, now]
      );

      await db.execute('UPDATE users SET weight_kg = $1, updated_at = $2 WHERE id = $3', [
        trendWeightKg,
        now,
        userId
      ]);

      res.status(201).json({ scaleWeightKg, trendWeightKg, expenditureKcal });
    } catch (err) {
      next(err);
    }
  });

  router.post('/analytics/apply-checkin', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const goal = req.body?.goal ? sanitizeText(req.body.goal, 40) : undefined;
      const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const nextKcal = Math.min(8000, Number(user.target_kcal) + 65);
      const nextCarbs = Math.min(2000, Number(user.target_carbs) + 16);
      const nextGoal = goal || user.goal_strategy;
      const now = new Date().toISOString();

      await db.execute(
        'UPDATE users SET target_kcal = $1, target_carbs = $2, goal_strategy = $3, updated_at = $4 WHERE id = $5',
        [nextKcal, nextCarbs, nextGoal, now, userId]
      );

      const updated = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      res.json({
        applied: true,
        deltaKcal: 65,
        carbsDeltaGrams: 16,
        profile: updated ? formatUserProfile(updated) : null
      });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 7. GET / PUT /v1/users/profile (with strict numeric clamping)
  // -------------------------------------------------------------------------
  router.get('/users/profile', async (_req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!user) {
        res.status(404).json({ error: 'User profile not found' });
        return;
      }
      res.json(formatUserProfile(user));
    } catch (err) {
      next(err);
    }
  });

  router.put('/users/profile', async (req, res, next) => {
    try {
      const userId = String(res.locals.userId);
      const current = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!current) {
        res.status(404).json({ error: 'User profile not found' });
        return;
      }

      const b = req.body ?? {};
      const now = new Date().toISOString();

      if (b.name !== undefined) {
        const candidateName = sanitizeText(b.name, 80);
        const blockedNamePattern = /\b(fuck|shit|bitch|nigger|nigga|faggot|cunt|retard|whore|slut|dick|pussy|asshole|hitler|nazi)\b/i;
        if (blockedNamePattern.test(candidateName)) {
          res.status(400).json({ error: 'Please choose an appropriate display name' });
          return;
        }
      }

      let nextBirthDate = current.birth_date ?? null;
      let nextAge = Math.round(clampNum(b.age, 10, 120, Number(current.age)));
      if (typeof b.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.birthDate)) {
        nextBirthDate = b.birthDate;
        const dob = new Date(`${b.birthDate}T12:00:00Z`);
        const today = new Date();
        let years = today.getUTCFullYear() - dob.getUTCFullYear();
        const mDiff = today.getUTCMonth() - dob.getUTCMonth();
        if (mDiff < 0 || (mDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
          years -= 1;
        }
        nextAge = Math.round(clampNum(years, 10, 120, nextAge));
      }

      const nextOnboardingDone =
        typeof b.onboardingDone === 'boolean'
          ? b.onboardingDone
            ? 1
            : 0
          : Number(current.onboarding_done ?? 0);

      let nextAvatarUrl = current.avatar_url ?? null;
      if (b.avatarUrl === null || b.avatarUrl === '') {
        nextAvatarUrl = null;
      } else if (
        typeof b.avatarUrl === 'string' &&
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.avatarUrl) &&
        b.avatarUrl.length <= 450_000
      ) {
        nextAvatarUrl = b.avatarUrl;
      }

      await db.execute(
        `UPDATE users SET
          name = $1,
          handle = $2,
          age = $3,
          height_cm = $4,
          weight_kg = $5,
          target_weight_kg = $6,
          activity_level = $7,
          goal_strategy = $8,
          units = $9,
          apple_health_sync = $10,
          target_kcal = $11,
          target_protein = $12,
          target_carbs = $13,
          target_fat = $14,
          birth_date = $15,
          onboarding_done = $16,
          tdee_kcal = $17,
          avatar_url = $18,
          updated_at = $19
        WHERE id = $20`,
        [
          b.name !== undefined ? sanitizeText(b.name, 80) || current.name : current.name,
          b.handle !== undefined ? sanitizeText(b.handle, 40) || current.handle : current.handle,
          nextAge,
          Math.round(clampNum(b.heightCm, 80, 260, Number(current.height_cm)) * 10) / 10,
          Math.round(clampNum(b.weightKg, 20, 400, Number(current.weight_kg)) * 10) / 10,
          Math.round(clampNum(b.targetWeightKg, 20, 400, Number(current.target_weight_kg)) * 10) / 10,
          b.activityLevel !== undefined ? sanitizeText(b.activityLevel, 60) : current.activity_level,
          b.goalStrategy !== undefined ? sanitizeText(b.goalStrategy, 40) : current.goal_strategy,
          b.units !== undefined ? sanitizeText(b.units, 30) : current.units,
          typeof b.appleHealthSync === 'boolean' ? (b.appleHealthSync ? 1 : 0) : current.apple_health_sync,
          Math.round(clampNum(b.targetKcal, 800, 8000, Number(current.target_kcal))),
          Math.round(clampNum(b.targetProtein, 0, 1000, Number(current.target_protein))),
          Math.round(clampNum(b.targetCarbs, 0, 1000, Number(current.target_carbs))),
          Math.round(clampNum(b.targetFat, 0, 1000, Number(current.target_fat))),
          nextBirthDate,
          nextOnboardingDone,
          Math.round(clampNum(b.tdeeKcal, 800, 10000, Number(current.tdee_kcal))),
          nextAvatarUrl,
          now,
          userId
        ]
      );

      const updated = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      res.json(updated ? formatUserProfile(updated) : null);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
