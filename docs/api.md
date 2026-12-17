# SmartPrint API Reference (`/api/v1`)

Interactive OpenAPI / Swagger UI is served at `http://localhost:4000/api/docs` when `apps/api` is running.

## Response Envelope

All responses use a consistent JSON envelope with `x-correlation-id`:

- Success: `{ "success": true, "data": ..., "correlationId": "..." }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "statusCode": 400 }, "correlationId": "..." }`

## Endpoint Groups

- **Health**: `GET /api/v1/health`
- **Public Shops**: `GET /api/v1/public/shops/:slug`, `GET /api/v1/public/shops/:slug/pricing`
- **Customer Sessions**: `POST /api/v1/customer-sessions`
- **Uploads**: `POST /api/v1/uploads`, `POST /api/v1/uploads/:id/complete`, `GET /api/v1/uploads/:id`
- **Quotes & Orders**: `POST /api/v1/print-orders/quote`, `POST /api/v1/print-orders`, `GET /api/v1/print-orders/:id`
- **Payments**: `POST /api/v1/payments/create`, `POST /api/v1/payments/webhook`
- **Shopkeeper Auth**: `POST /api/v1/shopkeeper/auth/(register|login|refresh|logout)`
- **Shopkeeper Shop/Pricing/Printer/QR**:
  - `POST /api/v1/shopkeeper/shops`, `GET/PATCH /api/v1/shopkeeper/shops/current`, `PATCH /api/v1/shopkeeper/shops/current/status`
  - `GET/PUT /api/v1/shopkeeper/shops/current/pricing`
  - `GET/PUT /api/v1/shopkeeper/shops/current/printer`
  - `GET /api/v1/shopkeeper/shops/current/qr`
- **Shopkeeper Orders & Agents**:
  - `GET /api/v1/shopkeeper/orders`, `GET /api/v1/shopkeeper/orders/:orderId`, `POST /api/v1/shopkeeper/orders/:orderId/(acknowledge|cancel)`
  - `POST /api/v1/shopkeeper/print-agents/pairing-code`, `GET /api/v1/shopkeeper/print-agents`, `POST /api/v1/shopkeeper/print-agents/:agentId/revoke`
- **Windows Print Agent**:
  - `POST /api/v1/print-agents/enroll`, `POST /api/v1/print-agents/heartbeat`, `POST /api/v1/print-agents/jobs/claim`
  - `GET /api/v1/print-agents/jobs/:jobId/download`
  - `POST /api/v1/print-agents/jobs/:jobId/(started|progress|succeeded|failed)`
