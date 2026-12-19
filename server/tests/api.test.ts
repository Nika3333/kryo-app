import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from '../app.js';
import { createDbAdapter, type DbAdapter } from '../db/client.js';
import { seedDatabase } from '../db/seed.js';

let db: DbAdapter;
let server: http.Server;
let baseUrl: string;

before(async () => {
  process.env.KRYO_DB_PATH = ':memory:';
  db = await createDbAdapter();
  await seedDatabase(db);
  const app = createApp(db);
  server = app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind test server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
  await db.close();
});

async function apiJson<T>(path: string, options?: RequestInit): Promise<{ status: number; data: T }> {
  const { headers, ...rest } = options || {};
  const res = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...(headers || {}) }
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('GET /v1/logs/daily returns seeded daily telemetry and meals', async () => {
  const { status, data } = await apiJson<{
    targets: { kcal: number; protein: number };
    totals: { kcal: number };
    remaining: { kcal: number; protein: number };
    meals: Array<{ id: string; name: string }>;
    recommended: Array<{ id: string }>;
  }>('/v1/logs/daily');

  assert.equal(status, 200);
  assert.equal(data.targets.kcal, 2050);
  assert.equal(data.totals.kcal, 1015);
  assert.equal(data.remaining.kcal, 1035);
  assert.equal(data.remaining.protein, 86);
  assert.equal(data.meals.length, 3);
  assert.ok(data.recommended.length >= 3);
});

test('GET /v1/logs/week returns 7-day mini progress summary', async () => {
  const { status, data } = await apiJson<{
    targetKcal: number;
    days: Array<{ date: string; kcal: number; pct: number; mealCount: number }>;
  }>('/v1/logs/week?days=7');

  assert.equal(status, 200);
  assert.equal(data.days.length, 7);
  assert.equal(data.targetKcal, 2050);
  const todayEntry = data.days[data.days.length - 1];
  assert.equal(todayEntry.kcal, 1015);
  assert.equal(todayEntry.mealCount, 3);
});

test('POST /v1/logs/daily and DELETE /v1/logs/daily/:id persist meal logs', async () => {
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
  assert.equal(created.data.totals.kcal, 1365);
  assert.equal(created.data.meals.length, 4);

  const deleted = await apiJson<{ totals: { kcal: number }; meals: unknown[] }>(
    `/v1/logs/daily/${created.data.loggedId}`,
    { method: 'DELETE' }
  );
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.totals.kcal, 1015);
  assert.equal(deleted.data.meals.length, 3);
});

test('POST /v1/vision/analyze-meal detects plate items with confidence & macros', async () => {
  const { status, data } = await apiJson<{
    model: string;
    items: Array<{ name: string; confidence: number; grams: number }>;
  }>('/v1/vision/analyze-meal', {
    method: 'POST',
    body: JSON.stringify({ preset: 'salmon' })
  });

  assert.equal(status, 200);
  assert.equal(data.items.length, 3);
  assert.equal(data.items[0].name, 'Grilled Atlantic Salmon');
  assert.ok(data.items[0].confidence >= 90);
});

test('GET /v1/foods/barcode/:upc returns seeded barcode product and 404 on unknown', async () => {
  const found = await apiJson<{ upc: string; brand: string; name: string; kcal: number }>(
    '/v1/foods/barcode/085004192841'
  );
  assert.equal(found.status, 200);
  assert.equal(found.data.brand, 'NORDIC DAIRY LABS');
  assert.equal(found.data.kcal, 110);

  const missing = await apiJson<{ error: string }>('/v1/foods/barcode/000000000000000000');
  assert.equal(missing.status, 404);
});

test('GET /v1/foods/search filters by query and tab', async () => {
  const { status, data } = await apiJson<{ items: Array<{ name: string }> }>(
    '/v1/foods/search?q=salmon&tab=Verified%20DB'
  );
  assert.equal(status, 200);
  assert.ok(data.items.some(item => item.name.toLowerCase().includes('salmon')));
});

test('POST /v1/ai/parse-natural-log parses natural meal descriptions', async () => {
  const { status, data } = await apiJson<{
    items: Array<{ name: string; grams: number; kcal: number }>;
    totals: { kcal: number; grams: number };
  }>('/v1/ai/parse-natural-log', {
    method: 'POST',
    body: JSON.stringify({ prompt: '200g grilled chicken breast and 150g jasmine rice' })
  });

  assert.equal(status, 200);
  assert.equal(data.items.length, 2);
  assert.equal(data.items[0].grams, 200);
  assert.equal(data.items[1].grams, 150);
  assert.equal(data.totals.kcal, 525);
});

test('GET /v1/analytics/expenditure returns adaptive TDEE and weight trend', async () => {
  const { status, data } = await apiJson<{
    tdeeKcal: number;
    trendWeightKg: number;
    weeklyBars: unknown[];
  }>('/v1/analytics/expenditure?range=30d&goal=Cut%20(-0.5%20kg%2Fwk)');

  assert.equal(status, 200);
  assert.equal(data.tdeeKcal, 2540);
  assert.equal(data.trendWeightKg, 78.4);
  assert.equal(data.weeklyBars.length, 4);
});

test('GET/PUT /v1/users/profile reads and updates user biometrics & targets', async () => {
  const initial = await apiJson<{ name: string; targetKcal: number }>('/v1/users/profile');
  assert.equal(initial.status, 200);
  assert.equal(initial.data.name, 'Alex Mercer');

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

test('Auth register/login isolates per-user meals and hides eaten recommended foods', async () => {
  const regA = await apiJson<{ token: string; user: { id: string; email: string } }>(
    '/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice', email: 'alice@example.com', password: 'password123' })
    }
  );
  assert.equal(regA.status, 201);
  assert.equal(regA.data.user.email, 'alice@example.com');

  const badLogin = await apiJson<{ error: string }>('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'alice@example.com', password: 'wrongpassword' })
  });
  assert.equal(badLogin.status, 401);

  const authA = { Authorization: `Bearer ${regA.data.token}` };
  const dailyBefore = await apiJson<{
    meals: unknown[];
    recommended: Array<{ name: string; kcal: number; p: number; c: number; f: number }>;
  }>('/v1/logs/daily', { headers: authA });
  assert.equal(dailyBefore.status, 200);
  assert.equal(dailyBefore.data.meals.length, 0);
  const picked = dailyBefore.data.recommended[0];
  assert.ok(picked);

  // Log the first recommended meal for Alice
  const logged = await apiJson<{
    meals: Array<{ name: string }>;
    recommended: Array<{ name: string }>;
  }>('/v1/logs/daily', {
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
  });
  assert.equal(logged.status, 201);
  assert.equal(logged.data.meals.length, 1);
  assert.ok(!logged.data.recommended.some(r => r.name === picked.name));

  // Register Bob and verify Alice's meal is NOT visible to Bob
  const regB = await apiJson<{ token: string }>('/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Bob', email: 'bob@example.com', password: 'password123' })
  });
  assert.equal(regB.status, 201);
  const bobDaily = await apiJson<{ meals: unknown[] }>('/v1/logs/daily', {
    headers: { Authorization: `Bearer ${regB.data.token}` }
  });
  assert.equal(bobDaily.status, 200);
  assert.equal(bobDaily.data.meals.length, 0);
});
