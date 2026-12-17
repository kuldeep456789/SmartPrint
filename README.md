# SmartPrint Monorepo

QR-based self-service document printing platform clearly separated into **Frontend**, **Backend**, **Database**, and **Print Agent**.

## Top-Level Folders

- `frontend/` — Next.js App Router customer UI & shopkeeper dashboard (`@smartprint/frontend`)
- `backend/` — NestJS modular monolith REST API (`@smartprint/backend`)
- `database/` — PostgreSQL Prisma schema, migrations, and seed data (`@smartprint/database`)
- `print-agent/` — Python 3.12+ Windows 10/11 USB Print Agent (`smartprint-agent`)
- `packages/` — Shared `@smartprint/contracts` & `@smartprint/config`
- `infrastructure/` — Docker Compose (`postgres` + `redis`) & production deployment notes
- `docs/` — Architecture, API, database, and environment documentation
- `scripts/` — Cross-workspace development & test scripts

## Root Commands

```powershell
npm install
npm run dev              # Run backend + frontend concurrently
npm run dev:frontend     # Run Next.js frontend only
npm run dev:backend      # Run NestJS backend only
npm run build            # Build all JS/TS workspaces
npm run lint             # Lint all JS/TS workspaces
npm run typecheck        # Type-check all JS/TS workspaces
npm test                 # Run backend unit + integration tests
npm run test:unit        # Run backend unit tests
npm run test:integration # Run backend integration tests
npm run test:agent       # Run Python Print Agent pytest suite
npm run db:generate      # Generate Prisma Client from database/prisma/schema.prisma
npm run db:validate      # Validate Prisma schema
npm run db:migrate:deploy
npm run db:seed
```
