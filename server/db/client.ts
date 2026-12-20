import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

export interface DbAdapter {
  dialect: 'sqlite' | 'postgres';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  execRaw(sql: string): Promise<void>;
  close(): Promise<void>;
}

function toSqliteQuery(sql: string, params: unknown[] = []): { sql: string; params: unknown[] } {
  const orderedParams: unknown[] = [];
  const normalized = sql.replace(/\$(\d+)/g, (_, idxStr: string) => {
    const idx = Number(idxStr) - 1;
    orderedParams.push(params[idx]);
    return '?';
  });
  return { sql: normalized, params: orderedParams };
}

class SqliteAdapter implements DbAdapter {
  dialect: 'sqlite' = 'sqlite';
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const converted = toSqliteQuery(sql, params);
    const stmt = this.db.prepare(converted.sql);
    return stmt.all(...(converted.params as never[])) as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const converted = toSqliteQuery(sql, params);
    const stmt = this.db.prepare(converted.sql);
    const res = stmt.run(...(converted.params as never[]));
    return { changes: Number(res.changes ?? 0) };
  }

  async execRaw(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresAdapter implements DbAdapter {
  dialect: 'postgres' = 'postgres';
  private pool: pg.Pool;

  constructor(connectionString: string) {
    const isSupabaseOrProd =
      connectionString.includes('supabase.co') ||
      connectionString.includes('neon.tech') ||
      process.env.NODE_ENV === 'production';

    this.pool = new pg.Pool({
      connectionString,
      ssl: isSupabaseOrProd && !connectionString.includes('localhost')
        ? { rejectUnauthorized: false }
        : undefined
    });
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.pool.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const res = await this.pool.query(sql, params);
    return { changes: res.rowCount ?? 0 };
  }

  async execRaw(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createDbAdapter(): Promise<DbAdapter> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl && (databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://'))) {
    const pgAdapter = new PostgresAdapter(databaseUrl);
    await initSchema(pgAdapter);
    return pgAdapter;
  }

  const dbPath = process.env.KRYO_DB_PATH?.trim() || path.resolve(process.cwd(), 'data', 'kryo.db');
  const sqliteAdapter = new SqliteAdapter(dbPath);
  await initSchema(sqliteAdapter);
  return sqliteAdapter;
}

async function initSchema(db: DbAdapter): Promise<void> {
  await db.execRaw(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      handle TEXT NOT NULL,
      age INTEGER NOT NULL,
      height_cm REAL NOT NULL,
      weight_kg REAL NOT NULL,
      target_weight_kg REAL NOT NULL,
      activity_level TEXT NOT NULL,
      goal_strategy TEXT NOT NULL,
      units TEXT NOT NULL,
      apple_health_sync INTEGER NOT NULL DEFAULT 1,
      target_kcal INTEGER NOT NULL DEFAULT 2050,
      target_protein INTEGER NOT NULL DEFAULT 185,
      target_carbs INTEGER NOT NULL DEFAULT 200,
      target_fat INTEGER NOT NULL DEFAULT 56,
      tdee_kcal INTEGER NOT NULL DEFAULT 2540,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      art TEXT NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      serving TEXT NOT NULL,
      serving_grams REAL NOT NULL,
      kcal REAL NOT NULL,
      protein REAL NOT NULL,
      carbs REAL NOT NULL,
      fat REAL NOT NULL,
      fiber REAL NOT NULL DEFAULT 0,
      potassium REAL NOT NULL DEFAULT 0,
      iron REAL NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 1,
      upc TEXT,
      nutri_grade TEXT,
      sugar REAL DEFAULT 0,
      sodium REAL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      time TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      name TEXT NOT NULL,
      art TEXT NOT NULL,
      source TEXT NOT NULL,
      grams REAL NOT NULL,
      kcal REAL NOT NULL,
      protein REAL NOT NULL,
      carbs REAL NOT NULL,
      fat REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weight_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      scale_weight_kg REAL NOT NULL,
      trend_weight_kg REAL NOT NULL,
      expenditure_kcal INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_meals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      art TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_grams REAL NOT NULL,
      total_kcal REAL NOT NULL,
      total_protein REAL NOT NULL,
      total_carbs REAL NOT NULL,
      total_fat REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_identities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_user_id TEXT NOT NULL,
      email TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(provider, provider_user_id)
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT,
      user_name TEXT,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      app_version TEXT,
      device_info TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_prefs (
      user_id TEXT PRIMARY KEY,
      support_alerts INTEGER NOT NULL DEFAULT 1,
      meal_reminders_enabled INTEGER NOT NULL DEFAULT 1,
      reminders_json TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      last_sent_key TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe additive column migrations for existing databases
  for (const colSql of [
    'ALTER TABLE users ADD COLUMN email TEXT',
    'ALTER TABLE users ADD COLUMN password_hash TEXT',
    'ALTER TABLE users ADD COLUMN birth_date TEXT',
    'ALTER TABLE support_tickets ADD COLUMN admin_reply TEXT',
    'ALTER TABLE support_tickets ADD COLUMN replied_at TEXT',
    'ALTER TABLE users ADD COLUMN onboarding_done INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE users ADD COLUMN ai_name TEXT',
    'ALTER TABLE users ADD COLUMN ai_style TEXT',
    'ALTER TABLE users ADD COLUMN ai_memory TEXT',
    'ALTER TABLE users ADD COLUMN ai_learn_from_chats INTEGER NOT NULL DEFAULT 1',
    'ALTER TABLE users ADD COLUMN ai_goggins_theme INTEGER NOT NULL DEFAULT 1',
    'ALTER TABLE users ADD COLUMN avatar_url TEXT',
    'ALTER TABLE sessions ADD COLUMN expires_at TEXT',
    'ALTER TABLE foods ADD COLUMN user_id TEXT'
  ]) {
    try {
      await db.execRaw(colSql);
    } catch {
      // Column already exists
    }
  }
}
