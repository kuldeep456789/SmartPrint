# SmartPrint Backend (`backend/`)

Modular monolith built with **NestJS**, **TypeScript**, and **Prisma Client** (schema & migrations live in `../database/`).

## Modules (`src/modules/`)

- `AuthModule` — Shopkeeper registration/login, Argon2id hashing, and refresh rotation
- `ShopsModule` — Public shop lookup & shopkeeper shop profile/pricing/QR management
- `SessionsModule` — Short-lived anonymous customer sessions
- `UploadsModule` — Signed upload intent, finalization, and server-side PDF.js validation
- `StorageModule` — Private local & S3-compatible object storage adapters
- `PricingModule` — Server-side integer-paise quote calculation
- `OrdersModule` — Transactional order creation, secure tracking, and shopkeeper order actions
- `PaymentsModule` — Provider boundary & raw-body HMAC-SHA256 idempotent webhooks
- `PrintersModule` — Single-printer configuration per shop
- `PrintJobsModule` — Durable job state machine, leases, stale-lease reclaim & retries
- `PrintAgentsModule` — One-time agent pairing, heartbeat & revocation
- `CleanupModule` — Scheduled cleanup of expired uploads & stale leases
- `HealthModule` — PostgreSQL and Redis health diagnostics

OpenAPI docs when running locally: `http://localhost:4000/api/docs`.
