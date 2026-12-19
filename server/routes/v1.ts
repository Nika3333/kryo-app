import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { Router, type Request } from 'express';
import type { DbAdapter } from '../db/client.js';
import { DEFAULT_LOG_DATE, DEFAULT_USER_ID } from '../db/seed.js';
import {
  analyzeMealVision,
  generateCoachReply,
  parseNaturalMealDescription
} from '../services/aiParser.js';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function getAuthenticatedUserId(req: Request, db: DbAdapter): Promise<string | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const row = await db.queryOne<{ user_id: string }>('SELECT user_id FROM sessions WHERE token = $1', [
    token
  ]);
  return row?.user_id ?? null;
}

async function getRequestUserId(req: Request, db: DbAdapter): Promise<string> {
  const authId = await getAuthenticatedUserId(req, db);
  return authId ?? DEFAULT_USER_ID;
}

async function createSession(db: DbAdapter, userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await db.execute('INSERT INTO sessions (token, user_id, created_at) VALUES ($1,$2,$3)', [
    token,
    userId,
    new Date().toISOString()
  ]);
  return token;
}

interface UserRow {
  id: string;
  name: string;
  handle: string;
  email?: string | null;
  password_hash?: string | null;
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
}

function formatUserProfile(u: UserRow) {
  return {
    id: u.id,
    name: u.name,
    handle: u.handle,
    email: u.email ?? null,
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

  const recommendedRows = await db.query<FoodRow>(
    'SELECT * FROM foods WHERE verified = 1 AND upc IS NULL ORDER BY protein DESC LIMIT 10'
  );
  const eatenNames = new Set(meals.map(m => m.name.trim().toLowerCase()));
  const filteredRecommended = recommendedRows
    .filter(f => !eatenNames.has(f.name.trim().toLowerCase()))
    .slice(0, 3);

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
      kcal: Math.max(0, Math.round(targetKcal - totals.kcal)),
      protein: Math.max(0, Math.round(targetP - totals.p)),
      carbs: Math.max(0, Math.round(targetC - totals.c)),
      fat: Math.max(0, Math.round(targetF - totals.f))
    },
    meals: meals.map(formatMeal),
    recommended: filteredRecommended.map(formatFood)
  };
}

export function createV1Router(db: DbAdapter): Router {
  const router = Router();

  // Healthcheck
  router.get('/health', async (_req, res) => {
    res.json({ ok: true, service: 'kryo-api', dialect: db.dialect, timestamp: new Date().toISOString() });
  });

  // -------------------------------------------------------------------------
  // 0. Authentication (/v1/auth/*) — Real multi-user accounts & sessions
  // -------------------------------------------------------------------------
  router.post('/auth/register', async (req, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!name) {
        res.status(400).json({ error: 'Name is required' });
        return;
      }
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters' });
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

      const id = `u_${Date.now()}_${randomBytes(4).toString('hex')}`;
      const handleBase = email.split('@')[0].replace(/[^a-z0-9]/gi, '').toLowerCase() || 'user';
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
      const userRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
      res.status(201).json({ token, user: userRow ? formatUserProfile(userRow) : null });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const userRow = await db.queryOne<UserRow>(
        'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const token = await createSession(db, userRow.id);
      res.json({ token, user: formatUserProfile(userRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', async (req, res, next) => {
    try {
      const token = extractBearerToken(req);
      if (token) {
        await db.execute('DELETE FROM sessions WHERE token = $1', [token]);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/me', async (req, res, next) => {
    try {
      const userId = await getAuthenticatedUserId(req, db);
      if (!userId) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }
      const userRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!userRow) {
        res.status(401).json({ error: 'Session user not found' });
        return;
      }
      res.json({ user: formatUserProfile(userRow) });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 1. GET /v1/logs/daily (+ POST / DELETE for full persistence)
  // -------------------------------------------------------------------------
  router.get('/logs/daily', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : DEFAULT_LOG_DATE;
      const summary = await buildDailySummary(db, userId, date);
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  // 7-day rolling summary for Home mini date rings
  router.get('/logs/week', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      const endDateStr =
        typeof req.query.endDate === 'string' && req.query.endDate
          ? req.query.endDate
          : DEFAULT_LOG_DATE;
      const days = Math.min(14, Math.max(3, Number(req.query.days) || 7));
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
      const userId = await getRequestUserId(req, db);
      const body = req.body ?? {};
      const date = typeof body.logDate === 'string' && body.logDate ? body.logDate : DEFAULT_LOG_DATE;
      const now = new Date();
      const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const name = String(body.name || '').trim();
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
          String(body.time || defaultTime),
          String(body.mealType || 'Meal'),
          name,
          String(body.art || 'ph-bowl-food'),
          String(body.source || 'VERIFIED DB'),
          Number(body.grams ?? 100),
          Math.round(Number(body.kcal ?? 0)),
          Math.round(Number(body.p ?? body.protein ?? 0) * 10) / 10,
          Math.round(Number(body.c ?? body.carbs ?? 0) * 10) / 10,
          Math.round(Number(body.f ?? body.fat ?? 0) * 10) / 10,
          now.toISOString()
        ]
      );

      const summary = await buildDailySummary(db, userId, date);
      res.status(201).json({ loggedId: id, ...summary });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/logs/daily/:id', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : DEFAULT_LOG_DATE;
      await db.execute('DELETE FROM meal_logs WHERE id = $1 AND user_id = $2', [
        req.params.id,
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
      const { imageBase64, filename, preset } = req.body ?? {};
      const analysis = await analyzeMealVision({ imageBase64, filename, preset });
      res.json(analysis);
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 3. GET /v1/foods/barcode/:upc
  // -------------------------------------------------------------------------
  router.get('/foods/barcode/:upc', async (req, res, next) => {
    try {
      const upc = String(req.params.upc || '').trim();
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
            const servingGrams = Math.round(Number(p.serving_quantity) || 100);
            const kcal100 = Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? 0);
            const p100 = Number(n.proteins_100g ?? n.proteins ?? 0);
            const c100 = Number(n.carbohydrates_100g ?? n.carbohydrates ?? 0);
            const f100 = Number(n.fat_100g ?? n.fat ?? 0);
            const fiber100 = Number(n.fiber_100g ?? n.fiber ?? 0);
            const sugar100 = Number(n.sugars_100g ?? n.sugars ?? 0);
            const sodium100 = Number(n.sodium_100g ?? 0) * 1000;
            const factor = servingGrams / 100;
            const nutriGrade = String(p.nutriscore_grade || 'B').toUpperCase().slice(0, 1);

            const newFood = {
              id: `bc_${upc}`,
              name: p.product_name.trim(),
              art: 'ph-package',
              brand: (p.brands || 'OPEN FOOD FACTS').split(',')[0].trim().toUpperCase(),
              category: 'Verified DB',
              serving: p.serving_size || `${servingGrams}g`,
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

            await db.execute(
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
            ).catch(() => {});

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
        // Offline or OpenFoodFacts timeout — fall through to 404 with sample UPCs
      }

      // Return all seeded sample UPCs in error hint for easy testing
      const samples = await db.query<{ upc: string; name: string }>(
        'SELECT upc, name FROM foods WHERE upc IS NOT NULL'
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
  // 4. GET /v1/foods/search
  // -------------------------------------------------------------------------
  router.get('/foods/search', async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const tab = typeof req.query.tab === 'string' ? req.query.tab.trim() : 'All';

      const countRow = await db.queryOne<{ cnt: number | string }>(
        'SELECT COUNT(*) AS cnt FROM foods WHERE verified = 1'
      );
      const verifiedCount = Number(countRow?.cnt ?? 0);

      // Recent tab reflects ONLY meals the user has actually logged
      if (tab === 'Recent') {
        const userId = await getRequestUserId(req, db);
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
        params.push(tab);
        conditions.push(`category = $${params.length}`);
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

      res.json({
        query: q,
        tab,
        totalVerifiedLabel: `${verifiedCount} VERIFIED`,
        verifiedCount,
        items: rows.map(formatFood)
      });
    } catch (err) {
      next(err);
    }
  });

  // Create custom food item directly in DB
  router.post('/foods', async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const name = String(b.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Food name is required' });
        return;
      }

      const id = `f_custom_${Date.now()}`;
      const servingGrams = Math.max(1, Number(b.servingGrams || 100));
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          id,
          name,
          String(b.art || 'ph-bowl-food'),
          String(b.brand || 'Custom Entry'),
          'Custom',
          String(b.serving || `${servingGrams}g`),
          servingGrams,
          Math.round(Number(b.kcal || 0)),
          Math.round(Number(b.p || 0) * 10) / 10,
          Math.round(Number(b.c || 0) * 10) / 10,
          Math.round(Number(b.f || 0) * 10) / 10,
          Math.round(Number(b.fiber || 0) * 10) / 10,
          Math.round(Number(b.potassium || 0)),
          Math.round(Number(b.iron || 0) * 10) / 10,
          0,
          null,
          'B',
          0,
          0,
          now
        ]
      );

      const created = await db.queryOne<FoodRow>('SELECT * FROM foods WHERE id = $1', [id]);
      res.status(201).json(created ? formatFood(created) : { id, name });
    } catch (err) {
      next(err);
    }
  });

  // Custom meal recipes
  router.get('/foods/custom-meals', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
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
      const { name, items, art } = req.body ?? {};
      if (!name || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Custom meal name and at least one ingredient are required' });
        return;
      }

      const totals = items.reduce(
        (acc, item) => {
          acc.grams += Number(item.grams || 0);
          acc.kcal += Number(item.kcal || 0);
          acc.p += Number(item.p || 0);
          acc.c += Number(item.c || 0);
          acc.f += Number(item.f || 0);
          return acc;
        },
        { grams: 0, kcal: 0, p: 0, c: 0, f: 0 }
      );

      const userId = await getRequestUserId(req, db);
      const id = `cm_${Date.now()}`;
      const foodId = `f_custom_${Date.now()}`;
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO custom_meals (
          id, user_id, name, art, items_json, total_grams, total_kcal,
          total_protein, total_carbs, total_fat, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          id,
          userId,
          String(name),
          String(art || 'ph-cooking-pot'),
          JSON.stringify(items),
          Math.round(totals.grams),
          Math.round(totals.kcal),
          Math.round(totals.p * 10) / 10,
          Math.round(totals.c * 10) / 10,
          Math.round(totals.f * 10) / 10,
          now
        ]
      );

      // Also save into foods table under 'Custom' category so Search -> Custom finds it
      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          foodId,
          String(name),
          String(art || 'ph-cooking-pot'),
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
          now
        ]
      );

      res.status(201).json({
        id,
        foodId,
        name: String(name),
        art: String(art || 'ph-cooking-pot'),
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
  // 5. POST /v1/ai/parse-natural-log
  // -------------------------------------------------------------------------
  router.post('/ai/parse-natural-log', async (req, res, next) => {
    try {
      const prompt = String(req.body?.prompt || '').trim();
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

  // AI Coach Chat endpoints
  router.get('/ai/coach-chat', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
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
      const userId = await getRequestUserId(req, db);
      const message = String(req.body?.message || '').trim();
      if (!message) {
        res.status(400).json({ error: 'Message text is required' });
        return;
      }

      const date = typeof req.body?.date === 'string' && req.body.date ? req.body.date : DEFAULT_LOG_DATE;
      const summary = await buildDailySummary(db, userId, date);

      const userMsgId = `cm_${Date.now()}_u`;
      const nowUser = new Date().toISOString();
      await db.execute(
        'INSERT INTO coach_messages (id, user_id, role, text, created_at) VALUES ($1,$2,$3,$4,$5)',
        [userMsgId, userId, 'user', message, nowUser]
      );

      const replyText = await generateCoachReply(message, summary.remaining, db);
      const botMsgId = `cm_${Date.now()}_a`;
      const nowBot = new Date(Date.now() + 5).toISOString();
      await db.execute(
        'INSERT INTO coach_messages (id, user_id, role, text, created_at) VALUES ($1,$2,$3,$4,$5)',
        [botMsgId, userId, 'assistant', replyText, nowBot]
      );

      const messages = await db.query<{ id: string; role: string; text: string; created_at: string }>(
        'SELECT id, role, text, created_at FROM coach_messages WHERE user_id = $1 ORDER BY created_at ASC, id ASC',
        [userId]
      );

      res.json({ reply: replyText, messages, remaining: summary.remaining });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/ai/coach-chat', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      await db.execute('DELETE FROM coach_messages WHERE user_id = $1', [userId]);
      res.json({ messages: [] });
    } catch (err) {
      next(err);
    }
  });

  // -------------------------------------------------------------------------
  // 6. GET /v1/analytics/expenditure (+ weigh-in & weekly check-in)
  // -------------------------------------------------------------------------
  router.get('/analytics/expenditure', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      const range = typeof req.query.range === 'string' ? req.query.range : '30d';
      const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      const goal = typeof req.query.goal === 'string' && req.query.goal
        ? req.query.goal
        : user?.goal_strategy || 'Cut (-0.5 kg/wk)';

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
      const tdeeKcal = Number(latest?.expenditure_kcal ?? user?.tdee_kcal ?? 2540);
      const trendWeightKg = Number(latest?.trend_weight_kg ?? user?.weight_kg ?? 78.4);
      const scaleWeightKg = Number(latest?.scale_weight_kg ?? 78.7);
      const weightDeltaKg =
        first && latest
          ? Math.round((Number(latest.trend_weight_kg) - Number(first.trend_weight_kg)) * 10) / 10
          : -1.8;

      const weeklySource = weightRows.slice(-4);
      const maxExp = Math.max(...weeklySource.map(w => Number(w.expenditure_kcal)), 2540);
      const weeklyBars = weeklySource.map((w, idx) => ({
        day: `W${idx + 1}`,
        date: w.log_date,
        val: Number(w.expenditure_kcal),
        pct: Math.max(45, Math.round((Number(w.expenditure_kcal) / maxExp) * 95))
      }));

      const goalOffset =
        goal.includes('Cut') ? -490 : goal.includes('Bulk') ? 260 : 0;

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
          date: 'Dec 14',
          deltaKcal: 65,
          carbsDeltaGrams: 16,
          message: `Your metabolic expenditure climbed +65 kcal/day. Accept +16g Carbs to maintain your exact ${goal} trajectory.`
        }
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/analytics/weigh-in', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
      const scaleWeightKg = Number(req.body?.scaleWeightKg);
      if (!Number.isFinite(scaleWeightKg) || scaleWeightKg <= 20 || scaleWeightKg > 350) {
        res.status(400).json({ error: 'Valid scaleWeightKg is required' });
        return;
      }

      const prev = await db.queryOne<{ trend_weight_kg: number; expenditure_kcal: number }>(
        'SELECT trend_weight_kg, expenditure_kcal FROM weight_logs WHERE user_id = $1 ORDER BY log_date DESC LIMIT 1',
        [userId]
      );

      const prevTrend = Number(prev?.trend_weight_kg ?? scaleWeightKg);
      const trendWeightKg = Math.round((prevTrend * 0.8 + scaleWeightKg * 0.2) * 10) / 10;
      const expenditureKcal = Number(prev?.expenditure_kcal ?? 2540);
      const today = new Date().toISOString().slice(0, 10);
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO weight_logs (
          id, user_id, log_date, scale_weight_kg, trend_weight_kg, expenditure_kcal, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`w_${Date.now()}`, userId, today, scaleWeightKg, trendWeightKg, expenditureKcal, now]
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
      const userId = await getRequestUserId(req, db);
      const goal = typeof req.body?.goal === 'string' ? req.body.goal : undefined;
      const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const nextKcal = Number(user.target_kcal) + 65;
      const nextCarbs = Number(user.target_carbs) + 16;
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
  // 7. GET / PUT /v1/users/profile
  // -------------------------------------------------------------------------
  router.get('/users/profile', async (req, res, next) => {
    try {
      const userId = await getRequestUserId(req, db);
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
      const userId = await getRequestUserId(req, db);
      const current = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [userId]);
      if (!current) {
        res.status(404).json({ error: 'User profile not found' });
        return;
      }

      const b = req.body ?? {};
      const now = new Date().toISOString();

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
          updated_at = $15
        WHERE id = $16`,
        [
          b.name ?? current.name,
          b.handle ?? current.handle,
          Number(b.age ?? current.age),
          Number(b.heightCm ?? current.height_cm),
          Number(b.weightKg ?? current.weight_kg),
          Number(b.targetWeightKg ?? current.target_weight_kg),
          b.activityLevel ?? current.activity_level,
          b.goalStrategy ?? current.goal_strategy,
          b.units ?? current.units,
          typeof b.appleHealthSync === 'boolean' ? (b.appleHealthSync ? 1 : 0) : current.apple_health_sync,
          Number(b.targetKcal ?? current.target_kcal),
          Number(b.targetProtein ?? current.target_protein),
          Number(b.targetCarbs ?? current.target_carbs),
          Number(b.targetFat ?? current.target_fat),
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
