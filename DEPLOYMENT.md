# DoodleVerse Production Deployment Guide

DoodleVerse uses a persistent Node.js + Socket.IO backend (do **not** deploy the backend as short-lived serverless functions) paired with a static React/Vite frontend and Managed PostgreSQL.

## 1. Managed PostgreSQL (Neon, Supabase, or Render PostgreSQL)

1. Provision a PostgreSQL 15+ database.
2. Copy the connection string (`postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require`).

## 2. Backend Deployment (Render / Railway / Persistent Node Host)

1. Connect this repository to Render using `render.yaml` (or configure manually):
   - **Root Directory**: `.` (monorepo root)
   - **Build Command**:
     `npm ci && npm --workspace=@doodleverse/shared run build && npm --workspace=@doodleverse/server run db:generate && npm --workspace=@doodleverse/server run build`
   - **Start Command**:
     `npm --workspace=@doodleverse/server run db:migrate:deploy && npm --workspace=@doodleverse/server run start`
   - **Health Check Path**: `/health`
2. Set environment variables:
   - `NODE_ENV=production`
   - `DATABASE_URL=<your-managed-postgres-url>`
   - `SESSION_SECRET=<strong-random-32+-char-secret>`
   - `CORS_ORIGIN=https://your-vercel-domain.vercel.app`
3. Verify `/health` returns `200 OK` with `"db": "connected"`.

## 3. Frontend Deployment (Netlify or Vercel)

### Option A: Netlify (Recommended)

1. Connect this repository to Netlify — [netlify.toml](netlify.toml) at the repo root automatically configures the monorepo build (`apps/web/dist`) and SPA fallback redirects (`/* -> /index.html`).
2. Add Netlify Environment Variables:
   - `VITE_API_URL=https://your-backend-service.onrender.com`
   - `VITE_SOCKET_URL=https://your-backend-service.onrender.com`
3. Trigger a deploy and ensure `CORS_ORIGIN` on the backend includes your Netlify URL (`https://your-site.netlify.app`).

### Option B: Vercel

1. Import the repository into Vercel and set **Root Directory** to `apps/web`.
2. `apps/web/vercel.json` configures the build and SPA rewrites automatically.
3. Add Vercel Environment Variables:
   - `VITE_API_URL=https://your-backend-service.onrender.com`
   - `VITE_SOCKET_URL=https://your-backend-service.onrender.com`
4. Redeploy and ensure `CORS_ORIGIN` on the backend matches your Vercel production URL (comma-separated if using multiple domains).
