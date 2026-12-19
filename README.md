# KRYO — Adaptive Nutrition & AI Vision Tracker

Full-stack mobile/web application built with React, Vite, Tailwind CSS, Phosphor Duotone + Lucide icons, Express, and a dual SQLite / PostgreSQL (Supabase) database layer.

## Design System
- **3-Color Palette**: `#FFFFFF` / `#F4F7FA` (Pure White cards & Cool Frost canvas), `#090D16` (Deep Obsidian hero cards & ink), `#1D63FF` / `#00C2FF` (Electric Cobalt & Arctic Cyan telemetry)
- **Icons**: Phosphor Duotone (`@phosphor-icons/web`) for food & nutrition badges + Lucide (`lucide-react`) for navigation and system controls
- **5-Tab Navigation**: Home, Search, Add Meal Hub (AI Photo Scan, Barcode Scanner, AI Description, Custom Meal Builder, Recent Foods), Statistics, Profile, plus Ask AI Nutrition Coach

## Backend API Routes (`/v1`)
- `GET /v1/logs/daily` — Daily calorie/macro summary, targets, logged meals, and Verified DB recommendations
- `POST /v1/logs/daily` & `DELETE /v1/logs/daily/:id` — Create and remove daily meal logs
- `POST /v1/vision/analyze-meal` — AI plate photo segmentation & per-100g nutrition estimation
- `GET /v1/foods/barcode/:upc` — UPC barcode lookup (seeded UPCs: `085004192841`, `012000161155`, `041303001233`, `038000138416`)
- `GET /v1/foods/search` — Search across `Recent`, `Verified DB`, and `Custom` foods
- `POST /v1/foods/custom-meals` — Save custom multi-ingredient recipes
- `POST /v1/ai/parse-natural-log` — Natural language meal description parser
- `GET /v1/ai/coach-chat` & `POST /v1/ai/coach-chat` — Live context-aware AI nutrition coach
- `GET /v1/analytics/expenditure` — Adaptive TDEE expenditure curve & smoothed weight trend
- `POST /v1/analytics/weigh-in` & `POST /v1/analytics/apply-checkin` — Weight logging & weekly check-in target updates
- `GET /v1/users/profile` & `PUT /v1/users/profile` — User biometrics, macro targets, and health sync preferences

## Local Development
```bash
npm install
npm run dev
```
- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001`
- Uses built-in SQLite (`./data/kryo.db`) automatically when `DATABASE_URL` is unset.
- To connect PostgreSQL or Supabase, set `DATABASE_URL` in `.env` (see `.env.example`).

## Authentication & Security
- Strict session-based authentication on all `/v1/*` data routes (no unauthenticated fallback).
- Passwords hashed with `crypto.scryptSync` + per-user random salt and verified in constant time (with dummy scrypt check on unknown emails).
- Session tokens stored SHA-256 hashed in the `sessions` table with 30-day expiry and delivered via `HttpOnly; SameSite=Lax` (+ `Secure` on HTTPS/production) cookies.
- Security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Permissions-Policy`, `Referrer-Policy`), `X-Powered-By` disabled, origin-checked CORS + CSRF origin protection, IP rate limiting, per-email failed-login lockout, barcode format validation (`6–14` digits), and per-user isolation on meals, custom foods, recipes, coach chat, weight logs, and profile.

### Multi-Provider OAuth Setup (Google, Apple, GitHub, Microsoft)
Set `APP_URL` to your deployed origin (e.g. `https://kryo-app.onrender.com`) and configure any provider env vars in Render / `.env`:
- **Google**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` → Callback: `<APP_URL>/v1/auth/oauth/google/callback`
- **Apple**: `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET` → Callback: `<APP_URL>/v1/auth/oauth/apple/callback`
- **GitHub**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` → Callback: `<APP_URL>/v1/auth/oauth/github/callback`
- **Microsoft**: `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` → Callback: `<APP_URL>/v1/auth/oauth/microsoft/callback`

## Production Build & Deployment
```bash
npm run build
npm start
```
Deployment configurations included for:
- Docker / Docker Compose (`Dockerfile`, `docker-compose.yml`)
- Render (`render.yaml`)
- Railway (`railway.json`)
