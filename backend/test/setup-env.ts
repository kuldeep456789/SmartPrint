process.env.NODE_ENV = process.env.NODE_ENV ?? "test";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://test:test@localhost:5432/test";
process.env.SESSION_SECRET =
  process.env.SESSION_SECRET ?? "test-session-secret-min-32-characters";
process.env.SHOPKEEPER_JWT_SECRET =
  process.env.SHOPKEEPER_JWT_SECRET ??
  "test-shopkeeper-jwt-secret-min-32-chars";
process.env.STORAGE_SIGNING_SECRET =
  process.env.STORAGE_SIGNING_SECRET ?? "test-storage-secret-min-32-characters";
process.env.PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET ?? "integration-webhook-secret-32-chars-min";
process.env.CUSTOMER_APP_BASE_URL =
  process.env.CUSTOMER_APP_BASE_URL ?? "https://smartprint.example";
