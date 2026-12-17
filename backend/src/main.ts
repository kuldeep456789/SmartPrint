import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import * as express from "express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    bodyParser: false,
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>("port") ?? 4000;
  const corsOrigin = configService.get<string>("corsOrigin") ?? "http://localhost:3000";
  const maxPdfSizeMb = configService.get<number>("maxPdfSizeMb") ?? 50;

  // Binary PDF upload limit for local private storage signed PUT endpoint
  app.use(
    "/api/v1/storage/local/upload",
    express.raw({
      type: ["application/pdf", "application/octet-stream"],
      limit: `${maxPdfSizeMb + 2}mb`,
    })
  );

  // Preserve rawBuffer for webhook HMAC signature verification
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.setGlobalPrefix("api/v1");

  app.enableCors({
    origin: corsOrigin.split(",").map((origin) => origin.trim()),
    methods: ["GET", "POST", "PUT", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-customer-session",
      "x-order-access-token",
      "x-correlation-id",
      "idempotency-key",
    ],
    exposedHeaders: ["x-correlation-id"],
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle("SmartPrint V1 — Customer Backend API")
    .setDescription(
      "Phase 2 modular monolith API for QR shop lookup, private PDF upload & validation, server-side integer-paise quotes, transactional order creation, verified webhook payments, and order tracking."
    )
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  await app.listen(port);
  logger.log(`SmartPrint API running on http://localhost:${port}/api/v1`);
  logger.log(`OpenAPI docs available at http://localhost:${port}/api/docs`);
}

bootstrap();
