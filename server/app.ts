import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { DbAdapter } from './db/client.js';
import {
  createRateLimiter,
  csrfOriginCheck,
  getAllowedOrigins,
  securityHeaders
} from './middleware/security.js';
import { createV1Router } from './routes/v1.js';

export function createApp(db: DbAdapter) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders);

  // Origin-checked CORS with credentials enabled for HttpOnly session cookies
  const configuredOrigins = new Set(getAllowedOrigins());
  app.use((req, res, next) => {
    cors({
      credentials: true,
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        const host = req.headers.host;
        const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
        const sameHost =
          host &&
          (normalized === `${proto}://${host}` ||
            normalized === `https://${host}` ||
            normalized === `http://${host}`);

        if (sameHost || configuredOrigins.has(normalized)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      }
    })(req, res, next);
  });

  // Strict CSRF Origin verification on state-changing requests
  app.use(csrfOriginCheck);

  // Higher body limit ONLY on AI Vision photo upload routes; tight cap elsewhere
  app.use('/v1/vision/analyze-meal', express.json({ limit: '6mb' }));
  app.use('/v1/vision/analyze-label', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  // General API rate limit
  const apiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 200,
    keyPrefix: 'api',
    message: 'Too many requests. Please slow down and try again.'
  });
  app.use('/v1', apiLimiter, createV1Router(db));

  // Serve compiled Vite SPA in production when dist/client exists
  const clientDistDir = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDistDir)) {
    app.use(
      express.static(clientDistDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        }
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/v1')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  // Unified JSON error handler (hide internal error details in production)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[KRYO API Error]', err);
    const isProd = process.env.NODE_ENV === 'production';
    res.status(500).json({ error: isProd ? 'Internal Server Error' : err.message || 'Internal Server Error' });
  });

  return app;
}
