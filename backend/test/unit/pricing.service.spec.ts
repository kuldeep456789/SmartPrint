import {
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ColorMode, PaperSize, ShopStatus, UploadStatus } from "@prisma/client";
import { PricingService } from "../../src/modules/pricing/pricing.service";
import type { PrismaService } from "../../src/database/prisma.service";
import type { ShopsService } from "../../src/modules/shops/shops.service";

describe("PricingService", () => {
  const session = {
    id: "sess_1",
    shopId: "shop_1",
    expiresAt: new Date(Date.now() + 60_000),
  };

  function makeService(overrides?: {
    upload?: Record<string, unknown> | null;
    capabilities?: Record<string, unknown>;
    pricing?: Array<Record<string, unknown>>;
  }) {
    const upload =
      overrides?.upload === undefined
        ? {
            id: "upl_1",
            shopId: "shop_1",
            sessionId: "sess_1",
            status: UploadStatus.VALIDATED,
            pageCount: 10,
            expiresAt: new Date(Date.now() + 60_000),
          }
        : overrides.upload;

    const prisma = {
      documentUpload: {
        findUnique: jest.fn().mockResolvedValue(upload),
      },
      printQuote: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "quo_1",
          ...data,
        })),
      },
    } as unknown as PrismaService;

    const configService = {
      get: jest.fn((key: string) => (key === "quoteTtlMinutes" ? 15 : undefined)),
    } as unknown as ConfigService;

    const shopsService = {
      assertShopActiveById: jest.fn().mockResolvedValue({
        shop: {
          id: "shop_1",
          status: ShopStatus.ACTIVE,
          pricing: overrides?.pricing ?? [
            {
              paperSize: PaperSize.A4,
              colorMode: ColorMode.BW,
              pricePerPagePaise: 200,
              active: true,
              version: 1,
            },
            {
              paperSize: PaperSize.A4,
              colorMode: ColorMode.COLOR,
              pricePerPagePaise: 1000,
              active: true,
              version: 1,
            },
          ],
        },
        capabilities: overrides?.capabilities ?? {
          bw: true,
          color: true,
          duplex: true,
          scan: true,
          xerox: true,
          paperSizes: [PaperSize.A4, PaperSize.A3],
        },
      }),
    } as unknown as ShopsService;

    return {
      service: new PricingService(prisma, configService, shopsService),
      prisma,
    };
  }

  it("calculates quote server-side in integer paise", async () => {
    const { service } = makeService();
    const quote = await service.createQuote(session, {
      uploadId: "upl_1",
      options: {
        paperSize: PaperSize.A4,
        colorMode: ColorMode.BW,
        copies: 2,
        duplex: false,
      },
    });

    expect(quote.pageCount).toBe(10);
    expect(quote.copies).toBe(2);
    expect(quote.unitPricePaise).toBe(200);
    expect(quote.totalAmountPaise).toBe(4000);
    expect(quote.currency).toBe("INR");
  });

  it("rejects unsupported color or duplex capabilities", async () => {
    const { service } = makeService({
      capabilities: {
        bw: true,
        color: false,
        duplex: false,
        paperSizes: [PaperSize.A4],
      },
    });

    await expect(
      service.createQuote(session, {
        uploadId: "upl_1",
        options: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.COLOR,
          copies: 1,
          duplex: false,
        },
      })
    ).rejects.toThrow(UnprocessableEntityException);

    await expect(
      service.createQuote(session, {
        uploadId: "upl_1",
        options: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.BW,
          copies: 1,
          duplex: true,
        },
      })
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it("rejects expired uploads and foreign session uploads", async () => {
    const { service: expiredSvc } = makeService({
      upload: {
        id: "upl_1",
        shopId: "shop_1",
        sessionId: "sess_1",
        status: UploadStatus.VALIDATED,
        pageCount: 5,
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await expect(
      expiredSvc.createQuote(session, {
        uploadId: "upl_1",
        options: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.BW,
          copies: 1,
          duplex: false,
        },
      })
    ).rejects.toThrow(ConflictException);

    const { service: foreignSvc } = makeService({
      upload: {
        id: "upl_1",
        shopId: "shop_1",
        sessionId: "other_session",
        status: UploadStatus.VALIDATED,
        pageCount: 5,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    await expect(
      foreignSvc.createQuote(session, {
        uploadId: "upl_1",
        options: {
          paperSize: PaperSize.A4,
          colorMode: ColorMode.BW,
          copies: 1,
          duplex: false,
        },
      })
    ).rejects.toThrow(ForbiddenException);
  });
});
