# SmartPrint Environment Variables

Never commit real `.env` files, database passwords, or signing secrets. Copy `.env.example` in each folder before running locally.

## Frontend (`frontend/.env.example`)

| Variable | Purpose | Default / Example |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_MAX_PDF_SIZE_MB` | Client-side PDF size limit (MB) | `50` |
| `NEXT_PUBLIC_PROTOTYPE_MODE` | Standalone prototype banner label when API URL is unset | `true` |
| `NEXT_PUBLIC_API_BASE_URL` | Optional Phase 2+ NestJS API URL | `http://localhost:4000/api/v1` |

## Backend (`backend/.env.example`)

| Variable | Purpose | Notes |
| :--- | :--- | :--- |
| `NODE_ENV`, `PORT`, `CORS_ORIGIN` | Server runtime & allowed frontend origin | `4000`, `http://localhost:3000` |
| `DATABASE_URL` | Neon / PostgreSQL connection string | Source of truth via Prisma |
| `REDIS_URL` | Optional Redis connection URL | Distributed rate limiting; falls back to in-memory if unset |
| `SESSION_SECRET`, `SHOPKEEPER_JWT_SECRET`, `STORAGE_SIGNING_SECRET`, `PAYMENT_WEBHOOK_SECRET` | Cryptographic signing secrets | Min 16–32 chars; unique per environment |
| `CUSTOMER_APP_BASE_URL` | Public web origin used for shop QR generation | `http://localhost:3000` |
| `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `S3_*` | Private PDF storage backend (`local` or `s3`) | Use `s3` in production |
| `PAYMENT_PROVIDER` | Payment adapter (`dev_stub` or `hmac_provider`) | Signed webhook required for `PAID` |
| `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_REQUESTS` | Public API rate limiting | `60`, `120` |

## Database (`database/.env.example`)

| Variable | Purpose | Notes |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL / Neon URL for Prisma CLI migrations & seeding | Matches `backend/.env` |

## Windows Print Agent (`print-agent/`)

Configuration is saved in `%LOCALAPPDATA%\SmartPrintAgent\config.json` during pairing, and the device credential is encrypted at rest via Windows DPAPI (`credential.dpapi`).
