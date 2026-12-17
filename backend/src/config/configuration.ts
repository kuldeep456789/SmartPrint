export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  customerAppBaseUrl: string;
  databaseUrl: string;
  redisUrl?: string;
  sessionSecret: string;
  shopkeeperJwtSecret: string;
  storageSigningSecret: string;
  paymentWebhookSecret: string;
  customerSessionTtlMinutes: number;
  shopkeeperAccessTtlMinutes: number;
  shopkeeperRefreshTtlDays: number;
  uploadIntentTtlMinutes: number;
  quoteTtlMinutes: number;
  maxPdfSizeMb: number;
  cleanupIntervalMinutes: number;
  storageDriver: "local" | "s3";
  storageLocalDir: string;
  apiPublicBaseUrl: string;
  s3: {
    bucket: string;
    region: string;
    endpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    forcePathStyle: boolean;
  };
  paymentProvider: "dev_stub" | "hmac_provider";
  rateLimitWindowSeconds: number;
  rateLimitMaxRequests: number;
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  customerAppBaseUrl:
    process.env.CUSTOMER_APP_BASE_URL ?? "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL || undefined,
  sessionSecret: process.env.SESSION_SECRET ?? "",
  shopkeeperJwtSecret:
    process.env.SHOPKEEPER_JWT_SECRET ?? process.env.SESSION_SECRET ?? "",
  storageSigningSecret: process.env.STORAGE_SIGNING_SECRET ?? "",
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET ?? "",
  customerSessionTtlMinutes: Number(
    process.env.CUSTOMER_SESSION_TTL_MINUTES ?? 60
  ),
  shopkeeperAccessTtlMinutes: Number(
    process.env.SHOPKEEPER_ACCESS_TTL_MINUTES ?? 15
  ),
  shopkeeperRefreshTtlDays: Number(
    process.env.SHOPKEEPER_REFRESH_TTL_DAYS ?? 7
  ),
  uploadIntentTtlMinutes: Number(process.env.UPLOAD_INTENT_TTL_MINUTES ?? 30),
  quoteTtlMinutes: Number(process.env.QUOTE_TTL_MINUTES ?? 15),
  maxPdfSizeMb: Number(process.env.MAX_PDF_SIZE_MB ?? 50),
  cleanupIntervalMinutes: Number(process.env.CLEANUP_INTERVAL_MINUTES ?? 5),
  storageDriver: process.env.STORAGE_DRIVER === "s3" ? "s3" : "local",
  storageLocalDir: process.env.STORAGE_LOCAL_DIR ?? "./.private-storage",
  apiPublicBaseUrl: process.env.API_PUBLIC_BASE_URL ?? "http://localhost:4000",
  s3: {
    bucket: process.env.S3_BUCKET ?? "smartprint-private-uploads",
    region: process.env.S3_REGION ?? "ap-south-1",
    endpoint: process.env.S3_ENDPOINT || undefined,
    accessKeyId: process.env.S3_ACCESS_KEY_ID || undefined,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  },
  paymentProvider:
    process.env.PAYMENT_PROVIDER === "hmac_provider"
      ? "hmac_provider"
      : "dev_stub",
  rateLimitWindowSeconds: Number(process.env.RATE_LIMIT_WINDOW_SECONDS ?? 60),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? 120),
});
