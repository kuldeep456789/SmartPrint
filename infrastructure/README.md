# SmartPrint Infrastructure

## Local Development Services

Start local PostgreSQL 16 and Redis 7 containers:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

Then run database migrations and seed development shops:

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

## Production Topology

- **Primary Database**: Neon PostgreSQL (`DATABASE_URL` with `?sslmode=require`). Source of truth for shops, pricing, uploads metadata, quotes, orders, payments, agents, and print jobs.
- **Cache & Coordination**: Managed Redis (`REDIS_URL`) used for distributed rate limiting (`RateLimitGuard`) and transient coordination. Never sole source of truth for orders or payments.
- **Document Storage**: Private S3-compatible bucket (`STORAGE_DRIVER=s3`) with public access disabled and short-lived presigned URLs.
- **Web (`apps/web`)**: Next.js App Router deployed independently; communicates exclusively with `apps/api` over HTTPS.
- **API (`apps/api`)**: NestJS modular monolith deployed behind HTTPS with strict `CORS_ORIGIN`.
- **Windows Print Agent (`apps/print-agent`)**: Outbound-only Python application on shopkeeper Windows 10/11 PCs; never requires inbound ports or direct DB/Redis credentials.
