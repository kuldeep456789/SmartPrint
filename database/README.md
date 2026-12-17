# SmartPrint Database (`database/`)

Contains the authoritative PostgreSQL schema, reproducible Prisma migrations, and development seed script.

## Structure

- `prisma/schema.prisma` — Models for shopkeepers, shops, versioned pricing, single-printer constraints, customer sessions, uploads, quotes, orders, payments, print agents, print jobs, and append-only event/audit logs.
- `prisma/migrations/` — Ordered SQL migrations (`init`, `phase3_shopkeeper`, `phase4_print_agents`).
- `prisma/seed.ts` — Development shops (`rahul-xerox`, `campus-print-hub`, `city-copy-offline`) and printer capabilities.

## Commands

```powershell
npm run db:generate
npm run db:validate
npm run db:migrate:deploy
npm run db:seed
```
