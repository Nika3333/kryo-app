import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from '../app.js';
import { createDbAdapter, type DbAdapter } from '../db/client.js';
import { seedDatabase } from '../db/seed.js';

let db: DbAdapter;
let server: http.Server;
let baseUrl: string;
let primaryToken: string;
let primaryCookie: string;

before(async () => {
  process.env.KRYO_DB_PATH = ':memory:';
  process.env.KRYO_DISABLE_RATE_LIMIT = '1';
  db = await createDbAdapter();
  await seedDatabase(db);
  const app = createApp(db);
  server = app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind test server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;

  // Register primary test user with strong password
  const res = await fetch(`${baseUrl}/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alex Mercer',
      email: 'alex.test@example.com',
      password: 'StrongPassword123'
    })
  });
  assert.equal(res.status, 201);
  const setCookie = res.headers.get('set-cookie') || '';
  primaryCookie = setCookie.split(';')[0];
  const body = (await res.json()) as { token: string };
  primaryToken = body.token;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
  await db.close();
});

async function apiJson<T>(
  path: string,
  options?: RequestInit,
  useAuth: 'bearer' | 'cookie' | 'none' = 'bearer'
): Promise<{ status: number; data: T; headers: Headers }> {
  const { headers, ...rest } = options || {};
  const authHeader: Record<string, string> = {};
  if (useAuth === 'bearer') {
    authHeader.Authorization = `Bearer ${primaryToken}`;
  } else if (useAuth === 'cookie') {
    authHeader.Cookie = primaryCookie;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...authHeader, ...(headers || {}) }
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data, headers: res.headers };
}

test('Security headers are applied and X-Powered-By is disabled', async () => {
  const res = await fetch(`${baseUrl}/v1/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));
  assert.ok(res.headers.get('permissions-policy')?.includes('camera=(self)'));
});

test('Unauthenticated requests to protected endpoints return 401', async () => {
  for (const path of [
    '/v1/logs/daily',
    '/v1/users/profile',
    '/v1/foods/search',
    '/v1/ai/coach-chat',
    '/v1/auth/me'
  ]) {
    const res = await apiJson(path, {}, 'none');
    assert.equal(res.status, 401, `Expected 401 for unauthenticated ${path}`);
  }
});

test('GET /v1/auth/providers lists Google, Apple, GitHub, Microsoft without secrets', async () => {
  const res = await apiJson<{
    providers: Array<{ id: string; name: string; configured: boolean }>;
  }>('/v1/auth/providers', {}, 'none');
  assert.equal(res.status, 200);
  const ids = res.data.providers.map(p => p.id);
  assert.deepEqual(ids, ['google', 'apple', 'github', 'microsoft']);
  assert.ok(!JSON.stringify(res.data).includes('SECRET_VALUE'));
});

test('Weak passwords are rejected and session tokens are stored SHA-256 hashed', async () => {
  const weak = await apiJson<{ error: string }>(
    '/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ name: 'Weak', email: 'weak@example.com', password: 'short' })
    },
    'none'
  );
  assert.equal(weak.status, 400);

  // Raw token must NOT appear in sessions table
  const rawMatch = await db.queryOne<{ token: string }>(
    'SELECT token FROM sessions WHERE token = $1',
    [primaryToken]
  );
  assert.equal(rawMatch, null);

  // Cookie-only auth works without Authorization header
  assert.ok(primaryCookie.startsWith('kryo_session='));
  const meByCookie = await apiJson<{ user: { email: string } }>('/v1/auth/me', {}, 'cookie');
  assert.equal(meByCookie.status, 200);
  assert.equal(meByCookie.data.user.email, 'alex.test@example.com');
});

test('Cross-origin POST with untrusted Origin is blocked by CSRF policy (403)', async () => {
  const res = await fetch(`${baseUrl}/v1/logs/daily`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${primaryToken}`,
      Origin: 'https://evil.example'
    },
    body: JSON.stringify({ name: 'Bad', kcal: 100 })
  });
  assert.equal(res.status, 403);
});

test('Invalid barcode format returns 400 (SSRF protection)', async () => {
  const bad = await apiJson<{ error: string }>('/v1/foods/barcode/not-a-valid-upc');
  assert.equal(bad.status, 400);
});

test('GET /v1/logs/daily, POST /v1/logs/daily, GET /v1/logs/week, and DELETE persist per user', async () => {
  const initial = await apiJson<{ meals: unknown[]; totals: { kcal: number } }>('/v1/logs/daily');
  assert.equal(initial.status, 200);
  assert.equal(initial.data.meals.length, 0);

  const created = await apiJson<{ loggedId: string; totals: { kcal: number }; meals: unknown[] }>(
    '/v1/logs/daily',
    {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Protein Bowl',
        art: 'ph-fork-knife',
        source: 'VERIFIED DB',
        grams: 250,
        kcal: 350,
        p: 40,
        c: 30,
        f: 8
      })
    }
  );
  assert.equal(created.status, 201);
  assert.equal(created.data.totals.kcal, 350);
  assert.equal(created.data.meals.length, 1);

  const week = await apiJson<{ days: Array<{ kcal: number; mealCount: number }> }>(
    '/v1/logs/week?days=7'
  );
  assert.equal(week.status, 200);
  assert.equal(week.data.days.length, 7);
  assert.equal(week.data.days[week.data.days.length - 1].kcal, 350);

  const edited = await apiJson<{ totals: { kcal: number }; meals: Array<{ name: string; kcal: number }> }>(
    `/v1/logs/daily/${created.data.loggedId}`,
    {
      method: 'PUT',
      body: JSON.stringify({ name: 'Edited Bowl', grams: 300, kcal: 420, p: 45, c: 35, f: 10 })
    }
  );
  assert.equal(edited.status, 200);
  assert.equal(edited.data.totals.kcal, 420);
  assert.equal(edited.data.meals[0].name, 'Edited Bowl');

  const deleted = await apiJson<{ totals: { kcal: number }; meals: unknown[] }>(
    `/v1/logs/daily/${created.data.loggedId}`,
    { method: 'DELETE' }
  );
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.totals.kcal, 0);
  assert.equal(deleted.data.meals.length, 0);
});

test('POST /v1/vision/analyze-meal, barcode lookup, search, NLP, analytics, and profile work', async () => {
  const vision = await apiJson<{ items: Array<{ name: string; confidence: number }> }>(
    '/v1/vision/analyze-meal',
    { method: 'POST', body: JSON.stringify({ preset: 'salmon' }) }
  );
  assert.equal(vision.status, 200);
  assert.equal(vision.data.items.length, 3);
  assert.ok(vision.data.items[0].confidence >= 90);

  const foundBc = await apiJson<{ brand: string; kcal: number }>('/v1/foods/barcode/085004192841');
  assert.equal(foundBc.status, 200);
  assert.equal(foundBc.data.brand, 'NORDIC DAIRY LABS');

  const missingBc = await apiJson('/v1/foods/barcode/00000000000000');
  assert.equal(missingBc.status, 404);

  const search = await apiJson<{ items: Array<{ name: string }> }>(
    '/v1/foods/search?q=salmon&tab=Verified%20DB'
  );
  assert.equal(search.status, 200);
  assert.ok(search.data.items.some(item => item.name.toLowerCase().includes('salmon')));

  const parsed = await apiJson<{ totals: { kcal: number } }>('/v1/ai/parse-natural-log', {
    method: 'POST',
    body: JSON.stringify({ prompt: '200g grilled chicken breast and 150g jasmine rice' })
  });
  assert.equal(parsed.status, 200);
  assert.equal(parsed.data.totals.kcal, 525);

  const analytics = await apiJson<{ tdeeKcal: number; recommendedDailyKcal: number }>(
    '/v1/analytics/expenditure?range=30d'
  );
  assert.equal(analytics.status, 200);
  assert.ok(analytics.data.tdeeKcal > 0);

  const updated = await apiJson<{ targetKcal: number; appleHealthSync: boolean }>(
    '/v1/users/profile',
    {
      method: 'PUT',
      body: JSON.stringify({ targetKcal: 2150, appleHealthSync: false })
    }
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.data.targetKcal, 2150);
  assert.equal(updated.data.appleHealthSync, false);
});

test('Full isolation across users for meals, custom foods, password change, and logout-all', async () => {
  const regA = await apiJson<{ token: string }>(
    '/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice', email: 'alice.sec@example.com', password: 'Password123' })
    },
    'none'
  );
  assert.equal(regA.status, 201);
  const authA = { Authorization: `Bearer ${regA.data.token}` };

  // Alice adds a custom food and logs a recommended meal
  const customA = await apiJson<{ id: string }>(
    '/v1/foods',
    {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({ name: 'Alice Secret Wrap', servingGrams: 180, kcal: 420, p: 32, c: 40, f: 14 })
    },
    'none'
  );
  assert.equal(customA.status, 201);

  const dailyA = await apiJson<{
    recommended: Array<{ name: string; kcal: number; p: number; c: number; f: number }>;
  }>('/v1/logs/daily', { headers: authA }, 'none');
  const picked = dailyA.data.recommended[0];
  const loggedA = await apiJson<{ recommended: Array<{ name: string }> }>(
    '/v1/logs/daily',
    {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({
        name: picked.name,
        art: 'ph-fork-knife',
        source: 'VERIFIED DB',
        grams: 150,
        kcal: picked.kcal,
        p: picked.p,
        c: picked.c,
        f: picked.f
      })
    },
    'none'
  );
  assert.equal(loggedA.status, 201);
  assert.ok(!loggedA.data.recommended.some(r => r.name === picked.name));

  // Bob registers and cannot see Alice's meals OR Alice's custom food
  const regB = await apiJson<{ token: string }>(
    '/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ name: 'Bob', email: 'bob.sec@example.com', password: 'Password123' })
    },
    'none'
  );
  assert.equal(regB.status, 201);
  const authB = { Authorization: `Bearer ${regB.data.token}` };

  const bobDaily = await apiJson<{ meals: unknown[] }>('/v1/logs/daily', { headers: authB }, 'none');
  assert.equal(bobDaily.data.meals.length, 0);

  const bobCustom = await apiJson<{ items: Array<{ name: string }> }>(
    '/v1/foods/search?tab=Custom',
    { headers: authB },
    'none'
  );
  assert.ok(!bobCustom.data.items.some(f => f.name === 'Alice Secret Wrap'));

  // Alice changes password -> old password fails, new password works
  const pwRes = await apiJson<{ ok: boolean }>(
    '/v1/auth/password',
    {
      method: 'PUT',
      headers: authA,
      body: JSON.stringify({ currentPassword: 'Password123', newPassword: 'NewPassword456' })
    },
    'none'
  );
  assert.equal(pwRes.status, 200);

  const oldLogin = await apiJson(
    '/v1/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email: 'alice.sec@example.com', password: 'Password123' })
    },
    'none'
  );
  assert.equal(oldLogin.status, 401);

  const newLogin = await apiJson<{ token: string }>(
    '/v1/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email: 'alice.sec@example.com', password: 'NewPassword456' })
    },
    'none'
  );
  assert.equal(newLogin.status, 200);

  // Logout all revokes Alice's sessions
  const logoutAll = await apiJson(
    '/v1/auth/logout-all',
    { method: 'POST', headers: { Authorization: `Bearer ${newLogin.data.token}` } },
    'none'
  );
  assert.equal(logoutAll.status, 200);

  const afterLogout = await apiJson('/v1/auth/me', { headers: authA }, 'none');
  assert.equal(afterLogout.status, 401);
});

test('Profile persists birthDate/onboardingDone and DELETE /v1/auth/account removes only that user', async () => {
  const regDel = await apiJson<{ token: string }>(
    '/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        name: 'Temp User',
        email: 'temp.delete@example.com',
        password: 'Password123'
      })
    },
    'none'
  );
  assert.equal(regDel.status, 201);
  const authDel = { Authorization: `Bearer ${regDel.data.token}` };

  const birthDate = '1998-06-15';
  const updated = await apiJson<{ birthDate: string; age: number; onboardingDone: boolean }>(
    '/v1/users/profile',
    {
      method: 'PUT',
      headers: authDel,
      body: JSON.stringify({ birthDate, heightCm: 178, onboardingDone: true })
    },
    'none'
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.data.birthDate, birthDate);
  assert.equal(updated.data.onboardingDone, true);
  assert.ok(updated.data.age >= 25 && updated.data.age <= 35);

  const deleted = await apiJson<{ ok: boolean }>(
    '/v1/auth/account',
    { method: 'DELETE', headers: authDel },
    'none'
  );
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.ok, true);

  // Deleted user's token is now invalid
  const meAfterDelete = await apiJson('/v1/auth/me', { headers: authDel }, 'none');
  assert.equal(meAfterDelete.status, 401);

  // Primary user is completely unaffected
  const primaryMe = await apiJson<{ user: { email: string } }>('/v1/auth/me');
  assert.equal(primaryMe.status, 200);
  assert.equal(primaryMe.data.user.email, 'alex.test@example.com');
});

test('Per-user AI Helper settings persist and learn preferences from chats', async () => {
  const initial = await apiJson<{ name: string; style: string; learnFromChats: boolean }>(
    '/v1/ai/settings'
  );
  assert.equal(initial.status, 200);
  assert.equal(initial.data.name, 'AI Coach');
  assert.equal(initial.data.learnFromChats, true);

  const saved = await apiJson<{ name: string; style: string; memory: string }>(
    '/v1/ai/settings',
    {
      method: 'PUT',
      body: JSON.stringify({ name: 'Nova', style: 'Goggins', learnFromChats: true, memory: '' })
    }
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.data.name, 'Nova');
  assert.equal(saved.data.style, 'Goggins');

  const chat = await apiJson<{ reply: string; memory: string }>('/v1/ai/coach-chat', {
    method: 'POST',
    body: JSON.stringify({ message: "I don't like mushrooms. Give me dinner ideas." })
  });
  assert.equal(chat.status, 200);
  assert.ok(chat.data.memory.toLowerCase().includes("don't like mushrooms"));
  assert.ok(chat.data.reply.toLowerCase().includes('remember'));

  const cleared = await apiJson<{ messages: unknown[] }>('/v1/ai/coach-chat', {
    method: 'DELETE'
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.messages.length, 0);
});
