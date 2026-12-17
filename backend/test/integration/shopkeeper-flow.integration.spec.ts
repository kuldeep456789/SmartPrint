/* eslint-disable @typescript-eslint/no-explicit-any */
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  ColorMode,
  OrderStatus,
  PaperSize,
  PaymentMethod,
  PrinterSetupStatus,
  PrinterStatus,
  ShopkeeperAccountStatus,
  ShopStatus,
} from "@prisma/client";
import * as express from "express";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { PrismaService } from "../../src/database/prisma.service";

function createPhase3PrismaMock() {
  let seq = 1;
  const nextId = (p: string) => `${p}_${seq++}`;

  const users: Array<Record<string, any>> = [];
  const sessions: Array<Record<string, any>> = [];
  const shops: Array<Record<string, any>> = [];
  const printers: Array<Record<string, any>> = [];
  const pricings: Array<Record<string, any>> = [];
  const orders: Array<Record<string, any>> = [];
  const statusEvents: Array<Record<string, any>> = [];
  const auditLogs: Array<Record<string, any>> = [];

  const mock: any = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(mock)),
    shopkeeperUser: {
      findUnique: jest.fn(async ({ where }: any) => {
        return (
          users.find(
            (u) =>
              (where.id && u.id === where.id) ||
              (where.email && u.email === where.email)
          ) ?? null
        );
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("usr"),
          accountStatus: ShopkeeperAccountStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        users.push(rec);
        return rec;
      }),
    },
    shopkeeperSession: {
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("sks"),
          revokedAt: null,
          createdAt: new Date(),
          ...data,
        };
        sessions.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = sessions.find(
          (s) => s.refreshTokenHash === where.refreshTokenHash
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.user
            ? { user: users.find((u) => u.id === found.userId) }
            : {}),
        };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = sessions.find((s) => s.id === where.id);
        Object.assign(rec!, data);
        return rec;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const s of sessions) {
          const matchUser = !where.userId || s.userId === where.userId;
          const matchToken =
            !where.refreshTokenHash ||
            s.refreshTokenHash === where.refreshTokenHash;
          const matchRevoked =
            where.revokedAt === undefined || s.revokedAt === where.revokedAt;
          if (matchUser && matchToken && matchRevoked) {
            Object.assign(s, data);
            count += 1;
          }
        }
        return { count };
      }),
    },
    shop: {
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = shops.find(
          (s) =>
            (where.id && s.id === where.id) ||
            (where.slug && s.slug === where.slug) ||
            (where.ownerUserId && s.ownerUserId === where.ownerUserId)
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.printers
            ? { printers: printers.filter((p) => p.shopId === found.id) }
            : {}),
          ...(include?.pricing
            ? {
                pricing: pricings.filter(
                  (p) => p.shopId === found.id && p.active === true
                ),
              }
            : {}),
        };
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("shop"),
          maxCopies: 100,
          rating: 4.8,
          completedOrdersLabel: "0+ orders",
          bannerImageUrl: "/images/rahul-xerox-banner.jpg",
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        shops.push(rec);
        return rec;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = shops.find((s) => s.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    printer: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = printers.find((p) => p.shopId === where.shopId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const rec = {
          id: nextId("prt"),
          status: PrinterStatus.ONLINE,
          setupStatus: PrinterSetupStatus.CONFIGURED,
          lastReportedStatus: null,
          lastSeenAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        printers.push(rec);
        return rec;
      }),
    },
    shopPricing: {
      findMany: jest.fn(async ({ where }: any) => {
        return pricings
          .filter((p) => p.shopId === where.shopId)
          .sort((a, b) => b.version - a.version);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const p of pricings) {
          if (p.shopId === where.shopId && p.active === where.active) {
            Object.assign(p, data);
            count += 1;
          }
        }
        return { count };
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("prc"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        pricings.push(rec);
        return rec;
      }),
    },
    printOrder: {
      findMany: jest.fn(async ({ where }: any) => {
        return orders
          .filter(
            (o) =>
              o.shopId === where.shopId &&
              (!where.status || o.status === where.status)
          )
          .map((o) => ({
            ...o,
            upload: { originalFilename: "Doc.pdf", pageCount: 5 },
            quote: {
              optionsJson: {
                paperSize: PaperSize.A4,
                colorMode: ColorMode.BW,
                copies: 1,
                duplex: false,
              },
              copies: 1,
              unitPricePaise: 250,
            },
            payments: [{ status: "SUCCEEDED", provider: "DEV_STUB", verifiedAt: new Date() }],
          }));
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const found = orders.find(
          (o) =>
            o.shopId === where.shopId &&
            where.OR.some(
              (c: any) =>
                (c.id && o.id === c.id) ||
                (c.orderCode && o.orderCode === c.orderCode)
            )
        );
        if (!found) return null;
        return {
          ...found,
          upload: { originalFilename: "Doc.pdf", pageCount: 5, originalSizeBytes: 1024 },
          quote: {
            optionsJson: {
              paperSize: PaperSize.A4,
              colorMode: ColorMode.BW,
              copies: 1,
              duplex: false,
            },
            copies: 1,
            unitPricePaise: 250,
            pricingVersion: 2,
          },
          payments: [{ status: "SUCCEEDED", provider: "DEV_STUB", verifiedAt: new Date() }],
          statusEvents: statusEvents.filter((e) => e.orderId === found.id),
        };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = orders.find((o) => o.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    orderStatusEvent: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("ose"), createdAt: new Date(), ...data };
        statusEvents.push(rec);
        return rec;
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(rec);
        return rec;
      }),
    },
    __seedOrderForShop: (shopId: string) => {
      orders.push({
        id: "ord_shop_test",
        orderCode: "SPT88888",
        shopId,
        paymentMethod: PaymentMethod.ONLINE,
        status: OrderStatus.PAID,
        amountPaise: 1250,
        currency: "INR",
        acknowledgedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date(),
      });
    },
    __getAuditLogs: () => auditLogs,
    __getPricings: () => pricings,
    __getPrinters: () => printers,
  };

  return mock;
}

describe("SmartPrint Phase 3 Shopkeeper Flow (Integration)", () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createPhase3PrismaMock>;

  beforeAll(async () => {
    prismaMock = createPhase3PrismaMock();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(express.json({ limit: "2mb" }));
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("handles shopkeeper registration, refresh rotation, shop setup, versioned pricing, single printer, QR, and shop-scoped orders", async () => {
    const server = app.getHttpServer();

    // 1. Register Shopkeeper A
    const regRes = await request(server)
      .post("/api/v1/shopkeeper/auth/register")
      .send({
        email: "ownerA@smartprint.example",
        password: "StrongPassword#1",
        fullName: "Owner A",
      })
      .expect(201);

    const tokenA = regRes.body.data.accessToken as string;
    const refreshA1 = regRes.body.data.refreshToken as string;

    // 2. Refresh Token Rotation + Reuse Detection
    const refreshRes = await request(server)
      .post("/api/v1/shopkeeper/auth/refresh")
      .send({ refreshToken: refreshA1 })
      .expect(200);
    const tokenA2 = refreshRes.body.data.accessToken as string;
    expect(tokenA2).toBeTruthy();

    // Reusing old refresh token must fail
    await request(server)
      .post("/api/v1/shopkeeper/auth/refresh")
      .send({ refreshToken: refreshA1 })
      .expect(401);

    // Re-login after reuse revocation
    const loginRes = await request(server)
      .post("/api/v1/shopkeeper/auth/login")
      .send({
        email: "ownerA@smartprint.example",
        password: "StrongPassword#1",
      })
      .expect(200);
    const activeTokenA = loginRes.body.data.accessToken as string;

    // 3. Create Shop & Configure Single Printer
    const shopRes = await request(server)
      .post("/api/v1/shopkeeper/shops")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({
        name: "Jharkhand Print Point",
        slug: "jharkhand-print-point",
        addressLine: "Station Road",
        city: "Ranchi",
        state: "Jharkhand",
      })
      .expect(201);
    const shopId = shopRes.body.data.id as string;
    expect(shopRes.body.data.status).toBe(ShopStatus.INACTIVE);

    // Configure Printer (called twice -> still enforces 1 printer!)
    await request(server)
      .put("/api/v1/shopkeeper/shops/current/printer")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({
        name: "Epson Desk 1",
        modelName: "L3250",
        capabilities: {
          bw: true,
          color: false,
          duplex: false,
          paperSizes: [PaperSize.A4],
        },
      })
      .expect(200);

    await request(server)
      .put("/api/v1/shopkeeper/shops/current/printer")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({
        name: "Epson Desk Updated",
        modelName: "L3250 Pro",
        capabilities: {
          bw: true,
          color: true,
          duplex: true,
          paperSizes: [PaperSize.A4, PaperSize.A3],
        },
      })
      .expect(200);
    expect(prismaMock.__getPrinters()).toHaveLength(1);

    // 4. Versioned Pricing Update
    await request(server)
      .put("/api/v1/shopkeeper/shops/current/pricing")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({
        maxCopies: 75,
        rates: [
          { paperSize: PaperSize.A4, colorMode: ColorMode.BW, pricePerPagePaise: 250 },
          { paperSize: PaperSize.A4, colorMode: ColorMode.COLOR, pricePerPagePaise: 1200 },
        ],
      })
      .expect(200);

    const v2Res = await request(server)
      .put("/api/v1/shopkeeper/shops/current/pricing")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({
        maxCopies: 80,
        rates: [
          { paperSize: PaperSize.A4, colorMode: ColorMode.BW, pricePerPagePaise: 300 },
        ],
      })
      .expect(200);
    expect(v2Res.body.data.pricingVersion).toBe(2);
    expect(prismaMock.__getPricings().filter((p: any) => p.active)).toHaveLength(1);

    // Activate Shop -> visible on Phase 2 Public Shop API!
    await request(server)
      .patch("/api/v1/shopkeeper/shops/current/status")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .send({ status: ShopStatus.ACTIVE })
      .expect(200);

    const publicPricing = await request(server)
      .get("/api/v1/public/shops/jharkhand-print-point/pricing")
      .expect(200);
    expect(publicPricing.body.data.pricing.A4.BW).toBe(300);

    // 5. QR Generation (no secrets)
    const qrRes = await request(server)
      .get("/api/v1/shopkeeper/shops/current/qr")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .expect(200);
    expect(qrRes.body.data.shopUrl).toBe(
      "https://smartprint.example/s/jharkhand-print-point"
    );
    expect(qrRes.body.data.svgMarkup).toContain("<svg");
    expect(qrRes.body.data.pngDataUrl).toContain("data:image/png;base64,");

    // 6. Shop-scoped Order Ownership Isolation
    prismaMock.__seedOrderForShop(shopId);

    const regB = await request(server)
      .post("/api/v1/shopkeeper/auth/register")
      .send({
        email: "ownerB@smartprint.example",
        password: "StrongPassword#2",
        fullName: "Owner B",
      })
      .expect(201);
    const tokenB = regB.body.data.accessToken as string;

    // Owner B has no shop yet -> cannot access Owner A's order!
    await request(server)
      .get("/api/v1/shopkeeper/orders/SPT88888")
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(404);

    // Owner A acknowledges their own paid order
    const ackRes = await request(server)
      .post("/api/v1/shopkeeper/orders/SPT88888/acknowledge")
      .set("Authorization", `Bearer ${activeTokenA}`)
      .expect(200);
    expect(ackRes.body.data.acknowledgedAt).toBeTruthy();

    // Verify audit logs captured key actions
    expect(prismaMock.__getAuditLogs().length).toBeGreaterThanOrEqual(5);
    void tokenA;
  });
});
