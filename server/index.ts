import 'dotenv/config';
import { createApp } from './app.js';
import { createDbAdapter } from './db/client.js';
import { seedDatabase } from './db/seed.js';
import { startReminderScheduler } from './services/pushService.js';

const PORT = Number(process.env.PORT || 3001);

async function bootstrap() {
  const db = await createDbAdapter();
  await seedDatabase(db);
  startReminderScheduler(db);

  const app = createApp(db);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[KRYO API] Listening on http://0.0.0.0:${PORT} (DB: ${db.dialect})`);
  });
}

bootstrap().catch(err => {
  console.error('[KRYO API] Failed to start:', err);
  process.exit(1);
});
