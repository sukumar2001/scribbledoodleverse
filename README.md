# DOODLEVERSE

**Draw. Guess. Laugh. Repeat.**

A full-stack, real-time multiplayer drawing and guessing party game built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, Express, Socket.IO, Prisma, and PostgreSQL.

## Architecture

- `packages/shared` — Shared TypeScript types, Zod validation schemas, game constants, and typed Socket.IO event contracts.
- `apps/server` — Authoritative Node.js + Express + Socket.IO backend with PostgreSQL/Prisma persistence, bcrypt password hashing, server-authoritative timers, rate limiting, and reconnection handling.
- `apps/web` — Responsive React + Vite frontend with an HTML5 pointer/touch drawing canvas, live 3-column desktop arena, mobile-ready layout, sound effects, and leaderboards.
- `e2e/` — Multi-browser Playwright end-to-end tests.

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start local PostgreSQL, backend (port 4000), and frontend (port 5173)
npm run dev
```

Or run individually:
```bash
npm run dev:db      # Starts local PostgreSQL on localhost:5432
npm run db:migrate  # Applies Prisma migrations
npm run dev:server  # Starts Express + Socket.IO server
npm run dev:web     # Starts Vite dev server
```

## Testing

```bash
npm run build       # Build shared, server, and web packages
npm test            # Run Vitest unit & Socket.IO integration tests
npm run test:e2e    # Run Playwright multi-browser E2E tests
```

## Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel + Render + Managed PostgreSQL instructions.
