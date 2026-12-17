# SmartPrint Architecture

## Top-Level Separation

- `frontend/` (`@smartprint/frontend`) — Next.js App Router customer UI & shopkeeper dashboard
- `backend/` (`@smartprint/backend`) — NestJS modular monolith REST API (`/api/v1`)
- `database/` (`@smartprint/database`) — PostgreSQL Prisma schema, migrations, and development seed script
- `print-agent/` (`smartprint-agent`) — Python 3.12+ Windows 10/11 USB Print Agent
- `packages/contracts/` (`@smartprint/contracts`) — Shared API envelopes, enums, and DTO types
- `packages/config/` (`@smartprint/config`) — Shared TypeScript base configuration
- `infrastructure/` — Local Docker Compose (`postgres` + `redis`) & production deployment guide
- `docs/` — Architecture, API, database, and environment documentation
- `scripts/` — Monorepo development & test runner scripts

## Backend Modules (`backend/src/modules`)

1. `AuthModule` — Shopkeeper Argon2id registration/login, access tokens, and refresh rotation
2. `ShopsModule` — Public shop lookup & shopkeeper shop profile/pricing/QR management
3. `SessionsModule` — Short-lived anonymous customer sessions scoped to a shop
4. `UploadsModule` — Signed upload intent, finalization, and server-side PDF.js validation
5. `StorageModule` — Replaceable private object storage (`LocalPrivateStorageAdapter` / `S3StorageAdapter`)
6. `PricingModule` — Server-side integer-paise quote calculation and expiry
7. `OrdersModule` — Transactional order creation, secure customer tracking, and shopkeeper order actions
8. `PaymentsModule` — Provider abstraction (`DEV_STUB` / `HMAC_PROVIDER`) and idempotent signed webhooks
9. `PrintersModule` — Single-printer configuration per shop (`printers.shop_id` unique constraint)
10. `PrintJobsModule` — Durable print-job creation, leases, stale-lease reclaim, and bounded retries
11. `PrintAgentsModule` — One-time agent pairing, device credentials, heartbeat, and revocation
12. `CleanupModule` — Scheduled expiry & deletion of abandoned/expired temporary uploads
13. `HealthModule` — PostgreSQL and Redis health diagnostics

## Frontend Feature Organization (`frontend/src`)

- `features/customer` — Shop landing page (`/s/[slug]`)
- `features/uploads` — Local PDF validation & preview (`/upload`)
- `features/printing` — Capability-constrained print options & live quote (`/print-options`)
- `features/orders` — Checkout, payment result, and order tracking (`/checkout`, `/payment-result`, `/order/[orderId]`)
- `features/shopkeeper` — Shopkeeper portal API integration & session helpers (`/shopkeeper/**`)
- `components`, `hooks`, `lib`, `stores`, `types`, `mocks`, `services`
