import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import type { DbAdapter } from '../db/client.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

export interface MealReminder {
  id: string;
  time: string; // HH:MM (24h)
  label: string;
}

export const DEFAULT_MEAL_REMINDERS: MealReminder[] = [
  { id: 'r-breakfast', time: '09:00', label: 'Breakfast' },
  { id: 'r-lunch', time: '14:00', label: 'Lunch' },
  { id: 'r-dinner', time: '19:30', label: 'Dinner' }
];

let configured = false;
let initialized = false;

export function initWebPush(): boolean {
  if (initialized) return configured;
  initialized = true;
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:support@nutricio.app').trim();
  if (!pub || !priv) {
    console.log('[Push] VAPID keys not configured; background Web Push is disabled.');
    configured = false;
    return false;
  }
  try {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
    console.log('[Push] Web Push (VAPID) enabled.');
  } catch (err) {
    console.error('[Push] Invalid VAPID configuration:', err instanceof Error ? err.message : err);
    configured = false;
  }
  return configured;
}

export function isPushConfigured(): boolean {
  if (!initialized) initWebPush();
  return configured;
}

export function getVapidPublicKey(): string | null {
  if (!initialized) initWebPush();
  return configured ? (process.env.VAPID_PUBLIC_KEY || '').trim() : null;
}

export async function sendPushToUser(
  db: DbAdapter,
  userId: string,
  payload: PushPayload
): Promise<number> {
  if (!isPushConfigured()) return 0;
  const subs = await db.query<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1',
    [userId]
  );
  if (subs.length === 0) return 0;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    tag: payload.tag || 'nutricio-general',
    url: payload.url || '/',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png'
  });

  let sent = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        },
        body,
        { TTL: 3600 }
      );
      sent += 1;
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        await db.execute('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]).catch(() => {});
      }
    }
  }
  return sent;
}

export async function sendPushToAdmins(
  db: DbAdapter,
  payload: PushPayload
): Promise<number> {
  if (!isPushConfigured()) return 0;
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!adminEmail) return 0;
  const admins = await db.query<{ id: string }>(
    'SELECT id FROM users WHERE LOWER(email) = $1',
    [adminEmail]
  );
  let total = 0;
  for (const admin of admins) {
    total += await sendPushToUser(db, admin.id, payload);
  }
  return total;
}

function getLocalDateAndTime(now: Date, timeZone: string): { date: string; time: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(now);
    const get = (t: string) => parts.find(p => p.type === t)?.value || '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      time: `${hour}:${get('minute')}`
    };
  } catch {
    return {
      date: now.toISOString().slice(0, 10),
      time: now.toISOString().slice(11, 16)
    };
  }
}

export function sanitizeReminders(input: unknown): MealReminder[] {
  if (!Array.isArray(input)) return DEFAULT_MEAL_REMINDERS;
  const out: MealReminder[] = [];
  for (const item of input.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const time = typeof raw.time === 'string' ? raw.time.trim() : '';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) continue;
    const label =
      typeof raw.label === 'string' && raw.label.trim()
        ? raw.label.trim().slice(0, 32)
        : 'Meal check-in';
    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 48)
        : `r_${Date.now()}_${randomBytes(2).toString('hex')}`;
    out.push({ id, time, label });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

export function startReminderScheduler(db: DbAdapter): NodeJS.Timeout | null {
  if (!initWebPush()) return null;

  const tick = async () => {
    try {
      const now = new Date();
      const prefs = await db.query<{
        user_id: string;
        meal_reminders_enabled: number;
        reminders_json: string;
        timezone: string;
        last_sent_key: string | null;
      }>(
        'SELECT user_id, meal_reminders_enabled, reminders_json, timezone, last_sent_key FROM notification_prefs WHERE meal_reminders_enabled = 1'
      );

      for (const p of prefs) {
        let reminders: MealReminder[] = [];
        try {
          reminders = sanitizeReminders(JSON.parse(p.reminders_json));
        } catch {
          continue;
        }
        if (reminders.length === 0) continue;

        const tz = p.timezone || 'UTC';
        const { date, time } = getLocalDateAndTime(now, tz);
        const match = reminders.find(r => r.time === time);
        if (!match) continue;

        const sendKey = `${date} ${time} ${match.id}`;
        if (p.last_sent_key === sendKey) continue;

        await db.execute(
          'UPDATE notification_prefs SET last_sent_key = $1, updated_at = $2 WHERE user_id = $3',
          [sendKey, now.toISOString(), p.user_id]
        );
        await sendPushToUser(db, p.user_id, {
          title: `Time to log ${match.label}`,
          body: 'Keep your nutrition streak going — log your meal in seconds.',
          tag: `meal-${match.id}`,
          url: '/'
        });
      }
    } catch (err) {
      console.error('[Push] Reminder tick error:', err instanceof Error ? err.message : err);
    }
  };

  // Run every 30s so we never skip a minute boundary
  const handle = setInterval(tick, 30_000);
  handle.unref?.();
  return handle;
}
