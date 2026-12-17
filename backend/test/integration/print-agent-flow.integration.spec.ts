/* eslint-disable @typescript-eslint/no-explicit-any */
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  AgentStatus,
  ColorMode,
  OrderStatus,
  PaperSize,
  PaymentMethod,
  PrinterSetupStatus,
  PrinterStatus,
  PrintJobStatus,
  ShopkeeperAccountStatus,
  ShopStatus,
} from "@prisma/client";
import * as express from "express";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { PDFDocument } from "pdf-lib";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { LocalPrivateStorageAdapter } from "../../src/modules/storage/local-private-storage.adapter";
import { PrismaService } from "../../src/database/prisma.service";

function createPhase4PrismaMock() {
  let seq = 1;
  const nextId = (p: string) => `${p}_${seq++}`;

  const users: Array<Record<string, any>> = [];
  const skSessions: Array<Record<string, any>> = [];
  const shops: Array<Record<string, any>> = [];
  const printers: Array<Record<string, any>> = [];
  const uploads: Array<Record<string, any>> = [];
  const quotes: Array<Record<string, any>> = [];
  const orders: Array<Record<string, any>> = [];
  const enrollments: Array<Record<string, any>> = [];
  const agents: Array<Record<string, any>> = [];
  const jobs: Array<Record<string, any>> = [];
  const jobEvents: Array<Record<string, any>> = [];
  const auditLogs: Array<Record<string, any>> = [];

  const mock: any = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(mock)),
    shopkeeperUser: {
      findUnique: jest.fn(async ({ where }: any) =>
        users.find(
          (u) =>
            (where.id && u.id === where.id) ||
            (where.email && u.email === where.email)
        ) ?? null
      ),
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
        const rec = { id: nextId("sks"), revokedAt: null, createdAt: new Date(), ...data };
        skSessions.push(rec);
        return rec;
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
          ...(include?.pricing ? { pricing: [] } : {}),
        };
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("shop"),
          maxCopies: 100,
          rating: 4.8,
          completedOrdersLabel: "0+ orders",
          bannerImageUrl: "/images/rahul-xerox-banner.jpg",
          status: ShopStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        shops.push(rec);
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
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        printers.push(rec);
        return rec;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = printers.find((p) => p.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    printOrder: {
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = orders.find((o) => o.id === where.id);
        if (!found) return null;
        return {
          ...found,
          ...(include?.shop
            ? {
                shop: {
                  ...shops.find((s) => s.id === found.shopId),
                  printers: printers.filter((p) => p.shopId === found.shopId),
                },
              }
            : {}),
        };
      }),
    },
    printAgentEnrollment: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("enr"), redeemedAt: null, createdAt: new Date(), ...data };
        enrollments.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const found = enrollments.find((e) => e.codeHash === where.codeHash);
        if (!found) return null;
        return {
          ...found,
          shop: shops.find((s) => s.id === found.shopId),
          printer: printers.find((p) => p.id === found.printerId),
        };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const matches = enrollments.filter(
          (e) => e.id === where.id && e.redeemedAt === where.redeemedAt
        );
        for (const m of matches) Object.assign(m, data);
        return { count: matches.length };
      }),
    },
    printAgent: {
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("agt"),
          status: AgentStatus.ACTIVE,
          revokedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        agents.push(rec);
        return rec;
      }),
      findUnique: jest.fn(async ({ where }: any) =>
        agents.find((a) => a.credentialHash === where.credentialHash) ?? null
      ),
      findFirst: jest.fn(async ({ where }: any) =>
        agents.find((a) => a.id === where.id && a.shopId === where.shopId) ?? null
      ),
      findMany: jest.fn(async ({ where }: any) =>
        agents.filter((a) => a.shopId === where.shopId)
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = agents.find((a) => a.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    printJob: {
      findUnique: jest.fn(async ({ where, include }: any) => {
        const found = jobs.find(
          (j) =>
            (where.id && j.id === where.id) ||
            (where.orderId && j.orderId === where.orderId)
        );
        if (!found) return null;
        const ord = orders.find((o) => o.id === found.orderId);
        return {
          ...found,
          ...(include?.order
            ? {
                order: {
                  ...ord,
                  upload: uploads.find((u) => u.id === ord?.uploadId),
                  quote: quotes.find((q) => q.id === ord?.quoteId),
                },
              }
            : {}),
        };
      }),
      findFirst: jest.fn(async ({ where, include }: any) => {
        const found = jobs.find(
          (j) =>
            j.shopId === where.shopId &&
            j.printerId === where.printerId &&
            j.status === where.status
        );
        if (!found) return null;
        const ord = orders.find((o) => o.id === found.orderId);
        return {
          ...found,
          ...(include?.order
            ? {
                order: {
                  ...ord,
                  upload: uploads.find((u) => u.id === ord?.uploadId),
                  quote: quotes.find((q) => q.id === ord?.quoteId),
                },
              }
            : {}),
        };
      }),
      findMany: jest.fn(async () => []),
      create: jest.fn(async ({ data }: any) => {
        const rec = {
          id: nextId("job"),
          spoolerSubmitted: false,
          attemptCount: 0,
          maxAttempts: 3,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        jobs.push(rec);
        return rec;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const rec = jobs.find((j) => j.id === where.id);
        Object.assign(rec!, data, { updatedAt: new Date() });
        return rec;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const matches = jobs.filter(
          (j) =>
            (!where.id || j.id === where.id) &&
            (!where.status || j.status === where.status)
        );
        for (const m of matches) Object.assign(m, data);
        return { count: matches.length };
      }),
    },
    printJobEvent: {
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: nextId("jbe"), createdAt: new Date(), ...data };
        jobEvents.push(rec);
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
    __seedPaidOrderWithStorageKey: (
      shopId: string,
      printerId: string,
      storageKey: string,
      sizeBytes: number
    ) => {
      const uploadId = nextId("upl");
      const quoteId = nextId("quo");
      const orderId = nextId("ord");
      uploads.push({
        id: uploadId,
        shopId,
        storageKey,
        originalSizeBytes: sizeBytes,
        pageCount: 2,
      });
      quotes.push({
        id: quoteId,
        uploadId,
        shopId,
        copies: 1,
        optionsJson: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.BW,
          copies: 1,
          duplex: false,
        },
      });
      orders.push({
        id: orderId,
        orderCode: "SPT70001",
        shopId,
        uploadId,
        quoteId,
        paymentMethod: PaymentMethod.ONLINE,
        status: OrderStatus.PAID,
        amountPaise: 400,
        currency: "INR",
      });
      const jobId = nextId("job");
      jobs.push({
        id: jobId,
        orderId,
        shopId,
        printerId,
        status: PrintJobStatus.QUEUED,
        attemptCount: 0,
        maxAttempts: 3,
        availableAt: new Date(Date.now() - 1000),
        spoolerSubmitted: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return { orderId, jobId };
    },
  };

  return mock;
}

describe("SmartPrint Phase 4 Print Agent Flow (Integration)", () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createPhase4PrismaMock>;
  let tempStorageDir: string;

  beforeAll(async () => {
    tempStorageDir = mkdtempSync(path.join(tmpdir(), "smartprint-p4-"));
    process.env.STORAGE_DRIVER = "local";
    process.env.STORAGE_LOCAL_DIR = tempStorageDir;

    prismaMock = createPhase4PrismaMock();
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
    rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it("enrolls agent with one-time code, heartbeats, claims job, downloads scoped PDF, completes, and blocks revoked agent", async () => {
    const server = app.getHttpServer();

    // 1. Register shopkeeper, create shop + single printer
    const reg = await request(server)
      .post("/api/v1/shopkeeper/auth/register")
      .send({
        email: "agentowner@smartprint.example",
        password: "StrongPassword#4",
        fullName: "Agent Shop Owner",
      })
      .expect(201);
    const skToken = reg.body.data.accessToken as string;

    const shopRes = await request(server)
      .post("/api/v1/shopkeeper/shops")
      .set("Authorization", `Bearer ${skToken}`)
      .send({
        name: "Agent Print Shop",
        slug: "agent-print-shop",
        addressLine: "Main Rd",
        city: "Ranchi",
        state: "Jharkhand",
      })
      .expect(201);
    const shopId = shopRes.body.data.id as string;

    const printerRes = await request(server)
      .put("/api/v1/shopkeeper/shops/current/printer")
      .set("Authorization", `Bearer ${skToken}`)
      .send({
        name: "Canon USB",
        capabilities: {
          bw: true,
          color: true,
          duplex: true,
          paperSizes: [PaperSize.A4],
        },
      })
      .expect(200);
    const printerId = printerRes.body.data.id as string;

    // 2. Issue one-time pairing code & enroll Python agent
    const pairRes = await request(server)
      .post("/api/v1/shopkeeper/print-agents/pairing-code")
      .set("Authorization", `Bearer ${skToken}`)
      .expect(201);
    const pairingCode = pairRes.body.data.pairingCode as string;

    const enrollRes = await request(server)
      .post("/api/v1/print-agents/enroll")
      .send({
        pairingCode,
        agentVersion: "1.0.0",
        osInfo: "Windows 11 Pro",
        selectedPrinterQueue: "Canon USB",
      })
      .expect(201);

    const { agentId, agentCredential } = enrollRes.body.data as {
      agentId: string;
      agentCredential: string;
    };
    expect(agentCredential).toBeTruthy();

    // Pairing code cannot be reused
    await request(server)
      .post("/api/v1/print-agents/enroll")
      .send({ pairingCode, agentVersion: "1.0.0" })
      .expect(409);

    // 3. Agent Heartbeat
    await request(server)
      .post("/api/v1/print-agents/heartbeat")
      .set("Authorization", `Bearer ${agentCredential}`)
      .send({ printerStatus: PrinterStatus.ONLINE })
      .expect(200);

    // 4. Write real PDF to private storage and seed QUEUED print job
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.addPage();
    const pdfBytes = Buffer.from(await pdf.save());

    const storageAdapter = app.get(LocalPrivateStorageAdapter);
    const storageKey = `uploads/${shopId}/jobdoc.pdf`;
    const signedPut = await storageAdapter.createSignedUploadUrl({
      storageKey,
      contentType: "application/pdf",
      maxBytes: 10_000_000,
      ttlSeconds: 60,
    });
    const putToken = new URL(signedPut.url).searchParams.get("token")!;
    await storageAdapter.writeUploadedObject(putToken, pdfBytes);

    prismaMock.__seedPaidOrderWithStorageKey(
      shopId,
      printerId,
      storageKey,
      pdfBytes.length
    );

    // 5. Claim Job -> Download PDF -> Started -> Progress -> Succeeded
    const claimRes = await request(server)
      .post("/api/v1/print-agents/jobs/claim")
      .set("Authorization", `Bearer ${agentCredential}`)
      .expect(200);

    const job = claimRes.body.data.job;
    expect(job).toBeTruthy();
    expect(job.orderCode).toBe("SPT70001");

    const dlUrl = new URL(job.downloadUrl);
    const dlRes = await request(server)
      .get(`${dlUrl.pathname}${dlUrl.search}`)
      .set("Authorization", `Bearer ${agentCredential}`)
      .expect(200);
    expect(Buffer.from(dlRes.body).subarray(0, 5).toString("ascii")).toBe("%PDF-");

    await request(server)
      .post(`/api/v1/print-agents/jobs/${job.jobId}/started`)
      .set("Authorization", `Bearer ${agentCredential}`)
      .send({ attemptId: job.attemptId })
      .expect(200);

    await request(server)
      .post(`/api/v1/print-agents/jobs/${job.jobId}/progress`)
      .set("Authorization", `Bearer ${agentCredential}`)
      .send({ attemptId: job.attemptId, stage: "SENT_TO_PRINTER" })
      .expect(200);

    const succRes = await request(server)
      .post(`/api/v1/print-agents/jobs/${job.jobId}/succeeded`)
      .set("Authorization", `Bearer ${agentCredential}`)
      .send({ attemptId: job.attemptId, spoolerJobId: "sp_99" })
      .expect(200);
    expect(succRes.body.data.status).toBe(PrintJobStatus.COMPLETED);

    // 6. Revoke agent -> subsequent heartbeat and claim blocked (403)
    await request(server)
      .post(`/api/v1/shopkeeper/print-agents/${agentId}/revoke`)
      .set("Authorization", `Bearer ${skToken}`)
      .expect(200);

    await request(server)
      .post("/api/v1/print-agents/heartbeat")
      .set("Authorization", `Bearer ${agentCredential}`)
      .send({ printerStatus: PrinterStatus.ONLINE })
      .expect(403);
  });
});
