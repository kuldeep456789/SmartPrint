import { plainToInstance, Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
  validateSync,
} from "class-validator";

class EnvironmentVariables {
  @IsOptional()
  @IsIn(["development", "test", "production"])
  NODE_ENV?: string = "development";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  PORT?: number = 4000;

  @IsOptional()
  @IsString()
  CORS_ORIGIN?: string = "http://localhost:3000";

  @IsOptional()
  @IsString()
  CUSTOMER_APP_BASE_URL?: string = "http://localhost:3000";

  @IsString()
  @MinLength(10)
  DATABASE_URL!: string;

  @IsOptional()
  @IsString()
  REDIS_URL?: string;

  @IsString()
  @MinLength(16)
  SESSION_SECRET!: string;

  @IsOptional()
  @IsString()
  @MinLength(16)
  SHOPKEEPER_JWT_SECRET?: string;

  @IsString()
  @MinLength(16)
  STORAGE_SIGNING_SECRET!: string;

  @IsString()
  @MinLength(16)
  PAYMENT_WEBHOOK_SECRET!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  CUSTOMER_SESSION_TTL_MINUTES?: number = 60;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  SHOPKEEPER_ACCESS_TTL_MINUTES?: number = 15;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  SHOPKEEPER_REFRESH_TTL_DAYS?: number = 7;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  UPLOAD_INTENT_TTL_MINUTES?: number = 30;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  QUOTE_TTL_MINUTES?: number = 15;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  MAX_PDF_SIZE_MB?: number = 50;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  CLEANUP_INTERVAL_MINUTES?: number = 5;

  @IsOptional()
  @IsIn(["local", "s3"])
  STORAGE_DRIVER?: string = "local";

  @IsOptional()
  @IsString()
  STORAGE_LOCAL_DIR?: string = "./.private-storage";

  @IsOptional()
  @IsString()
  API_PUBLIC_BASE_URL?: string = "http://localhost:4000";

  @IsOptional()
  @IsIn(["dev_stub", "hmac_provider"])
  PAYMENT_PROVIDER?: string = "dev_stub";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  RATE_LIMIT_WINDOW_SECONDS?: number = 60;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  RATE_LIMIT_MAX_REQUESTS?: number = 120;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((err) => Object.values(err.constraints ?? {}).join(", "))
      .filter(Boolean)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${messages}`);
  }

  return validatedConfig;
}
