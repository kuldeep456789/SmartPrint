/* eslint-disable @typescript-eslint/no-explicit-any */
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  ColorMode,
  OrderStatus,
  PaperSize,
  PaymentMethod,
  PaymentStatus,
  PrinterStatus,
  ShopStatus,
  UploadStatus,
} from "@prisma/client";
import * as express from "express";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { PDFDocument } from "pdf-lib";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { signHmacSha256 } from "../../src/common/utils/crypto.util";
import { PrismaService } from "../../src/database/prisma.service";

function createInMemoryPrismaMock() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const shops = [
    {
      id: "shop_1001",
      slug: "rahul-xerox",
      name: "Rahul Xerox & Printing",
      addressLine: "Main Market",
      city: "Ranchi",
      state: "Jharkhand",
      status: ShopStatus.ACTIVE,
      rating: 4.8,
      completedOrdersLabel: "325+ orders",
      bannerImageUrl: "/images/rahul-xerox-banner.jpg",
      counterCodeHint: "Counter #1 — Main Desk",
    },
  ];
  const printers = [
    {
      id: "prt_1",
      shopId: "shop_1001",
      name: "Canon Main",
      status: PrinterStatus.ONLINE,
      capabilitiesJson: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: [PaperSize.A4, PaperSize.A3],
      },
    },
  ];
  const pricings = [
    {
      id: "prc_1",
      shopId: "shop_1001",
      paperSize: PaperSize.A4,
      colorMode: ColorMode.BW,
      pricePerPagePaise: 200,
      active: true,
      version: 1,
    },
    {
      id: "prc_2",
      shopId: "shop_1001",
      paperSize: PaperSize.A4,
      colorMode: ColorMode.COLOR,
      pricePerPagePaise: 1000,
      active: true,
      version: 1,
    },
  ];

  const sessions: Array<Record<string, any>> = [];
  const uploads: Array<Record<string, any>> = [];
  const quotes: Array<Record<string, any>> = [];
  const orders: Array<Record<string, any>> = [];
  const payments: Array<Record<string, any>> = [];
  const statusEvents: Array<Record<string, any>> = [];
  const webhookEvents: Array<Record<string, any>> = [];

  const mock: any = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(mock)),
    shop: {
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = shops.find(
          (s) =>
            (where.slug && s.slug === where.slug) ||
            (where.id && s.id === where.id)
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.printers
            ? { printers: printers.filter((p) => p.shopId === found.id) }
            : {}),
          ...(include?.pricing
            ? { pricing: pricings.filter((p) => p.shopId === found.id && p.active) }
            : {}),
        };
      }),
    },
    customerSession: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("sess"), createdAt: new Date(), ...data };
        sessions.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return sessions.find((s) => s.tokenHash === where.tokenHash) ?? null;
      }),
      deleteMany: jest.fn(async () => ({ count: 0 })),
    },
    documentUpload: {
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("upl"),
          createdAt: new Date(),
          updatedAt: new Date(),
          pageCount: null,
          rejectionReason: null,
          deletedAt: null,
          ...data,
        };
        uploads.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return uploads.find((u) => u.id === where.id) ?? null;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = uploads.find((u) => u.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
      updateMany: jest.fn(async () => ({ count: 0 })),
      findMany: jest.fn(async () => []),
    },
    printQuote: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("quo"), createdAt: new Date(), ...data };
        quotes.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return quotes.find((q) => q.id === where.id) ?? null;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = quotes.find((q) => q.id === where.id);
        Object.assign(rec!, data);
        return rec;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const matches = quotes.filter(
          (q) => q.id === where.id && q.status === where.status
        );
        for (const m of matches) Object.assign(m, data);
        return { count: matches.length };
      }),
    },
    printOrder: {
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("ord"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        orders.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = orders.find(
          (o) =>
            (where.id && o.id === where.id) ||
            (where.idempotencyKey && o.idempotencyKey === where.idempotencyKey)
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.payments
            ? { payments: payments.filter((p) => p.orderId === found.id) }
            : {}),
        };
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const orList = where.OR ?? [];
        const found = orders.find((o) =>
          orList.some(
            (cond: any) =>
              (cond.id && o.id === cond.id) ||
              (cond.orderCode && o.orderCode === cond.orderCode)
          )
        );
        if (!found) return null;
        return {
          ...found,
          shop: shops.find((s) => s.id === found.shopId),
          upload: uploads.find((u) => u.id === found.uploadId),
          quote: quotes.find((q) => q.id === found.quoteId),
          payments: payments.filter((p) => p.orderId === found.id),
          statusEvents: statusEvents.filter((e) => e.orderId === found.id),
        };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = orders.find((o) => o.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    payment: {
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("pay"),
          createdAt: new Date(),
          updatedAt: new Date(),
          verifiedAt: null,
          ...data,
        };
        payments.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = payments.find(
          (p) =>
            (where.idempotencyKey && p.idempotencyKey === where.idempotencyKey) ||
            (where.providerReference &&
              p.providerReference === where.providerReference)
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.order
            ? { order: orders.find((o) => o.id === found.orderId) }
            : {}),
        };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = payments.find((p) => p.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    orderStatusEvent: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("evt"), createdAt: new Date(), ...data };
        statusEvents.push(rec);
        return rec;
      }),
    },
    webhookEventLog: {
      findUnique: jest.fn(async ({ where }: any) => {
        return (
          webhookEvents.find(
            (w) =>
              w.provider === where.provider_eventId.provider &&
              w.eventId === where.provider_eventId.eventId
          ) ?? null
        );
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("wlog"), processedAt: new Date(), ...data };
        webhookEvents.push(rec);
        return rec;
      }),
    },
  };

  return mock;
}

describe("SmartPrint Phase 2 Customer Flow (Integration)", () => {
  let app: INestApplication;
  let tempStorageDir: string;
  const webhookSecret = "integration-webhook-secret-32-chars-min";

  beforeAll(async () => {
    tempStorageDir = mkdtempSync(path.join(tmpdir(), "smartprint-storage-"));

    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
    process.env.SESSION_SECRET = "integration-session-secret-32-chars";
    process.env.STORAGE_SIGNING_SECRET = "integration-storage-secret-32-chars";
    process.env.PAYMENT_WEBHOOK_SECRET = webhookSecret;
    process.env.STORAGE_DRIVER = "local";
    process.env.STORAGE_LOCAL_DIR = tempStorageDir;
    process.env.PAYMENT_PROVIDER = "dev_stub";

    const prismaMock = createInMemoryPrismaMock();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true, bodyParser: false });
    app.use(
      "/api/v1/storage/local/upload",
      express.raw({ type: ["application/pdf", "application/octet-stream"], limit: "55mb" })
    );
    app.use(
      express.json({
        limit: "2mb",
        verify: (req, _res, buf) => {
          (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
        },
      })
    );
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it("completes the full shop -> session -> signed PDF upload -> quote -> idempotent order -> signed webhook flow", async () => {
    const server = app.getHttpServer();

    // 1. Health + Shop Lookup
    const healthRes = await request(server).get("/api/v1/health").expect(200);
    expect(healthRes.body.success).toBe(true);
    expect(healthRes.body.correlationId).toBeTruthy();

    const shopRes = await request(server)
      .get("/api/v1/public/shops/rahul-xerox")
      .expect(200);
    expect(shopRes.body.data.name).toBe("Rahul Xerox & Printing");

    const pricingRes = await request(server)
      .get("/api/v1/public/shops/rahul-xerox/pricing")
      .expect(200);
    expect(pricingRes.body.data.pricing.A4.BW).toBe(200);

    await request(server).get("/api/v1/public/shops/non-existent").expect(404);

    // 2. Create Anonymous Customer Session
    const sessionRes = await request(server)
      .post("/api/v1/customer-sessions")
      .send({ shopSlug: "rahul-xerox" })
      .expect(201);
    const sessionToken = sessionRes.body.data.sessionToken as string;
    expect(sessionToken).toBeTruthy();

    // 3. Generate valid 4-page PDF & Upload via Signed URL
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.addPage();
    pdf.addPage();
    pdf.addPage();
    const pdfBytes = Buffer.from(await pdf.save());

    const intentRes = await request(server)
      .post("/api/v1/uploads")
      .set("x-customer-session", sessionToken)
      .send({
        fileName: "Notes.pdf",
        fileSizeBytes: pdfBytes.length,
        mimeType: "application/pdf",
      })
      .expect(201);

    const { uploadId, uploadUrl } = intentRes.body.data as {
      uploadId: string;
      uploadUrl: string;
    };
    const parsedUploadUrl = new URL(uploadUrl);

    await request(server)
      .put(`${parsedUploadUrl.pathname}${parsedUploadUrl.search}`)
      .set("Content-Type", "application/pdf")
      .send(pdfBytes)
      .expect(200);

    const completeRes = await request(server)
      .post(`/api/v1/uploads/${uploadId}/complete`)
      .set("x-customer-session", sessionToken)
      .expect(201);

    expect(completeRes.body.data.status).toBe(UploadStatus.VALIDATED);
    expect(completeRes.body.data.pageCount).toBe(4);

    // 4. Reject invalid PDF on another upload intent
    const badBytes = Buffer.from("not-a-pdf-content", "utf8");
    const badIntentRes = await request(server)
      .post("/api/v1/uploads")
      .set("x-customer-session", sessionToken)
      .send({
        fileName: "fake.pdf",
        fileSizeBytes: badBytes.length,
        mimeType: "application/pdf",
      })
      .expect(201);
    const badUrl = new URL(badIntentRes.body.data.uploadUrl);
    await request(server)
      .put(`${badUrl.pathname}${badUrl.search}`)
      .set("Content-Type", "application/pdf")
      .send(badBytes)
      .expect(200);
    await request(server)
      .post(`/api/v1/uploads/${badIntentRes.body.data.uploadId}/complete`)
      .set("x-customer-session", sessionToken)
      .expect(422);

    // 5. Server-side Quote (4 pages * 2 copies * 200 paise = 1600 paise)
    const quoteRes = await request(server)
      .post("/api/v1/print-orders/quote")
      .set("x-customer-session", sessionToken)
      .send({
        uploadId,
        options: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.BW,
          copies: 2,
          duplex: false,
        },
      })
      .expect(201);

    const { quoteId, totalAmountPaise } = quoteRes.body.data;
    expect(totalAmountPaise).toBe(1600);

    // 6. Order Creation with Idempotency
    const orderRes = await request(server)
      .post("/api/v1/print-orders")
      .set("x-customer-session", sessionToken)
      .set("idempotency-key", "idem-order-key-1")
      .send({
        uploadId,
        quoteId,
        paymentMethod: PaymentMethod.ONLINE,
      })
      .expect(201);

    const { orderId, orderAccessToken, status } = orderRes.body.data;
    expect(status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(orderAccessToken).toBeTruthy();

    // Replay same idempotency key does NOT create duplicate order
    const replayRes = await request(server)
      .post("/api/v1/print-orders")
      .set("x-customer-session", sessionToken)
      .set("idempotency-key", "idem-order-key-1")
      .send({
        uploadId,
        quoteId,
        paymentMethod: PaymentMethod.ONLINE,
      })
      .expect(201);
    expect(replayRes.body.data.orderId).toBe(orderId);
    expect(replayRes.body.data.idempotentReplay).toBe(true);

    // 7. Secure Order Retrieval
    await request(server).get(`/api/v1/print-orders/${orderId}`).expect(401);
    await request(server)
      .get(`/api/v1/print-orders/${orderId}`)
      .set("Authorization", "Bearer wrong-token")
      .expect(403);
    const getOrderRes = await request(server)
      .get(`/api/v1/print-orders/${orderId}`)
      .set("Authorization", `Bearer ${orderAccessToken}`)
      .expect(200);
    expect(getOrderRes.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);

    // 8. Payment Intent & Signed Webhook Verification
    const payRes = await request(server)
      .post("/api/v1/payments/create")
      .set("Authorization", `Bearer ${orderAccessToken}`)
      .set("idempotency-key", "idem-pay-1")
      .send({ orderId })
      .expect(201);

    const { providerReference, isDevelopmentStub } = payRes.body.data;
    expect(isDevelopmentStub).toBe(true);

    const webhookPayload = {
      eventId: "evt_int_1",
      providerReference,
      orderId,
      amountPaise: 1600,
      currency: "INR",
      outcome: "SUCCEEDED",
    };
    const rawWebhook = JSON.stringify(webhookPayload);
    const validSignature = signHmacSha256(rawWebhook, webhookSecret);

    // Reject forged signature
    await request(server)
      .post("/api/v1/payments/webhook")
      .set("x-webhook-signature", "bad-signature")
      .set("Content-Type", "application/json")
      .send(rawWebhook)
      .expect(401);

    // Accept valid signature
    const hookRes = await request(server)
      .post("/api/v1/payments/webhook")
      .set("x-webhook-signature", validSignature)
      .set("Content-Type", "application/json")
      .send(rawWebhook)
      .expect(201);
    expect(hookRes.body.data.paymentStatus).toBe(PaymentStatus.SUCCEEDED);

    // Verify order is now PAID
    const updatedOrderRes = await request(server)
      .get(`/api/v1/print-orders/${orderId}`)
      .set("Authorization", `Bearer ${orderAccessToken}`)
      .expect(200);
    expect(updatedOrderRes.body.data.status).toBe(OrderStatus.PAID);
    expect(updatedOrderRes.body.data.timeline).toHaveLength(2);
  });
});
