# SmartPrint Database Guide (`database/`)

PostgreSQL (Neon in production, Docker Compose Postgres 16 in local dev) is the authoritative system of record.

## Schema Organization (`database/prisma/schema.prisma`)

- **Shopkeeper & Ownership**: `shopkeeper_users`, `shopkeeper_sessions`, `shops` (`owner_user_id` unique)
- **Pricing & Printer**: `shop_pricing` (integer paise + `version`), `printers` (`shop_id` unique — max 1 printer per shop)
- **Customer & Document Flow**: `customer_sessions`, `document_uploads`, `print_quotes`, `print_orders`, `payments`, `order_status_events`, `webhook_event_logs`
- **Print Agent & Jobs**: `print_agent_enrollments`, `print_agents`, `print_jobs` (`order_id` unique), `print_job_events`, `audit_logs`

## Migrations

1. `20261216000000_init` — Customer backend foundation
2. `20261216000100_phase3_shopkeeper` — Shopkeeper auth, ownership, pricing versions, single printer constraint & audit logs
3. `20261216000200_phase4_print_agents` — Print agents, pairing codes, durable print jobs & events
