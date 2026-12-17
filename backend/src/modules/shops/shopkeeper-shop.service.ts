import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrinterSetupStatus, PrinterStatus, Prisma, ShopStatus } from "@prisma/client";
import * as QRCode from "qrcode";
import { PrismaService } from "@/database/prisma.service";
import type {
  CreateShopkeeperShopDto,
  UpdateShopkeeperShopDto,
  UpdateShopPricingDto,
  UpdateShopStatusDto,
  UpsertPrinterDto,
} from "./dto/shop.dto";

@Injectable()
export class ShopkeeperShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {}

  async requireOwnedShop(userId: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { ownerUserId: userId },
      include: {
        printers: true,
        pricing: { where: { active: true } },
      },
    });

    if (!shop) {
      throw new NotFoundException({
        code: "SHOP_NOT_ONBOARDED",
        message: "You have not created a shop yet. Complete shop onboarding first.",
      });
    }

    return shop;
  }

  async getCurrentShop(userId: string) {
    const shop = await this.requireOwnedShop(userId);
    const printer = shop.printers[0] ?? null;

    return {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      addressLine: shop.addressLine,
      city: shop.city,
      state: shop.state,
      contactPhone: shop.contactPhone,
      status: shop.status,
      maxCopies: shop.maxCopies,
      counterCodeHint: shop.counterCodeHint,
      publicUrl: this.buildPublicShopUrl(shop.slug),
      printer: printer
        ? {
            id: printer.id,
            name: printer.name,
            modelName: printer.modelName,
            status: printer.status,
            setupStatus: printer.setupStatus,
            lastReportedStatus: printer.lastReportedStatus,
            lastSeenAt: printer.lastSeenAt?.toISOString() ?? null,
            capabilities: printer.capabilitiesJson,
          }
        : null,
      pricingCount: shop.pricing.length,
    };
  }

  async createShop(userId: string, dto: CreateShopkeeperShopDto) {
    const existingOwnerShop = await this.prisma.shop.findUnique({
      where: { ownerUserId: userId },
      select: { id: true },
    });

    if (existingOwnerShop) {
      throw new ConflictException({
        code: "SHOP_ALREADY_EXISTS",
        message: "This shopkeeper account already owns a shop.",
      });
    }

    const normalizedSlug = dto.slug.trim().toLowerCase();
    const slugTaken = await this.prisma.shop.findUnique({
      where: { slug: normalizedSlug },
      select: { id: true },
    });

    if (slugTaken) {
      throw new ConflictException({
        code: "SLUG_ALREADY_TAKEN",
        message: `Shop slug "${normalizedSlug}" is already in use.`,
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.create({
        data: {
          ownerUserId: userId,
          name: dto.name.trim(),
          slug: normalizedSlug,
          addressLine: dto.addressLine.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          contactPhone: dto.contactPhone?.trim() || null,
          counterCodeHint: dto.counterCodeHint?.trim() || "Main Counter",
          status: ShopStatus.INACTIVE,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "SHOP_CREATED",
          metadataJson: { slug: shop.slug, status: shop.status },
        },
      });

      return shop;
    });

    return {
      id: created.id,
      slug: created.slug,
      name: created.name,
      addressLine: created.addressLine,
      city: created.city,
      state: created.state,
      contactPhone: created.contactPhone,
      status: created.status,
      maxCopies: created.maxCopies,
      counterCodeHint: created.counterCodeHint,
      publicUrl: this.buildPublicShopUrl(created.slug),
    };
  }

  async updateCurrentShop(userId: string, dto: UpdateShopkeeperShopDto) {
    const shop = await this.requireOwnedShop(userId);
    const nextSlug = dto.slug ? dto.slug.trim().toLowerCase() : shop.slug;

    if (nextSlug !== shop.slug) {
      const slugTaken = await this.prisma.shop.findUnique({
        where: { slug: nextSlug },
        select: { id: true },
      });
      if (slugTaken && slugTaken.id !== shop.id) {
        throw new ConflictException({
          code: "SLUG_ALREADY_TAKEN",
          message: `Shop slug "${nextSlug}" is already in use.`,
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.shop.update({
        where: { id: shop.id },
        data: {
          name: dto.name?.trim() ?? shop.name,
          slug: nextSlug,
          addressLine: dto.addressLine?.trim() ?? shop.addressLine,
          city: dto.city?.trim() ?? shop.city,
          state: dto.state?.trim() ?? shop.state,
          contactPhone:
            dto.contactPhone !== undefined
              ? dto.contactPhone.trim() || null
              : shop.contactPhone,
          counterCodeHint:
            dto.counterCodeHint?.trim() ?? shop.counterCodeHint,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "SHOP_PROFILE_UPDATED",
          metadataJson: { slug: saved.slug, name: saved.name },
        },
      });

      return saved;
    });

    return {
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      addressLine: updated.addressLine,
      city: updated.city,
      state: updated.state,
      contactPhone: updated.contactPhone,
      status: updated.status,
      maxCopies: updated.maxCopies,
      counterCodeHint: updated.counterCodeHint,
      publicUrl: this.buildPublicShopUrl(updated.slug),
    };
  }

  async updateCurrentShopStatus(userId: string, dto: UpdateShopStatusDto) {
    const shop = await this.requireOwnedShop(userId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.shop.update({
        where: { id: shop.id },
        data: { status: dto.status },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "SHOP_STATUS_CHANGED",
          metadataJson: { from: shop.status, to: dto.status },
        },
      });

      return saved;
    });

    return {
      shopId: updated.id,
      slug: updated.slug,
      status: updated.status,
    };
  }

  async getCurrentPricing(userId: string) {
    const shop = await this.requireOwnedShop(userId);
    const maxVersion = shop.pricing.reduce(
      (max, r) => (r.version > max ? r.version : max),
      1
    );

    return {
      shopId: shop.id,
      slug: shop.slug,
      maxCopies: shop.maxCopies,
      pricingVersion: maxVersion,
      currency: "INR",
      rates: shop.pricing.map((r) => ({
        paperSize: r.paperSize,
        colorMode: r.colorMode,
        pricePerPagePaise: r.pricePerPagePaise,
        version: r.version,
      })),
      capabilities: shop.printers[0]?.capabilitiesJson ?? null,
    };
  }

  async updateCurrentPricing(userId: string, dto: UpdateShopPricingDto) {
    const shop = await this.requireOwnedShop(userId);

    const seenKeys = new Set<string>();
    for (const rate of dto.rates) {
      const key = `${rate.paperSize}:${rate.colorMode}`;
      if (seenKeys.has(key)) {
        throw new UnprocessableEntityException({
          code: "DUPLICATE_PRICING_COMBINATION",
          message: `Duplicate pricing row for ${rate.paperSize} ${rate.colorMode}.`,
        });
      }
      seenKeys.add(key);
    }

    const latestRows = await this.prisma.shopPricing.findMany({
      where: { shopId: shop.id },
      select: { version: true },
      orderBy: { version: "desc" },
      take: 1,
    });
    const nextVersion = (latestRows[0]?.version ?? 0) + 1;

    await this.prisma.$transaction(async (tx) => {
      await tx.shopPricing.updateMany({
        where: { shopId: shop.id, active: true },
        data: { active: false },
      });

      for (const rate of dto.rates) {
        await tx.shopPricing.create({
          data: {
            shopId: shop.id,
            paperSize: rate.paperSize,
            colorMode: rate.colorMode,
            pricePerPagePaise: rate.pricePerPagePaise,
            active: true,
            version: nextVersion,
          },
        });
      }

      await tx.shop.update({
        where: { id: shop.id },
        data: { maxCopies: dto.maxCopies },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "PRICING_UPDATED",
          metadataJson: {
            version: nextVersion,
            maxCopies: dto.maxCopies,
            ratesCount: dto.rates.length,
          },
        },
      });
    });

    return this.getCurrentPricing(userId);
  }

  async getCurrentPrinter(userId: string) {
    const shop = await this.requireOwnedShop(userId);
    const printer = shop.printers[0] ?? null;

    return {
      shopId: shop.id,
      printer: printer
        ? {
            id: printer.id,
            name: printer.name,
            modelName: printer.modelName,
            status: printer.status,
            setupStatus: printer.setupStatus,
            lastReportedStatus: printer.lastReportedStatus,
            lastSeenAt: printer.lastSeenAt?.toISOString() ?? null,
            capabilities: printer.capabilitiesJson,
          }
        : null,
    };
  }

  async upsertCurrentPrinter(userId: string, dto: UpsertPrinterDto) {
    const shop = await this.requireOwnedShop(userId);

    if (!dto.capabilities.bw && !dto.capabilities.color) {
      throw new UnprocessableEntityException({
        code: "INVALID_PRINTER_CAPABILITIES",
        message: "Printer must support at least Black & White or Color printing.",
      });
    }

    const capabilitiesPayload = {
      bw: dto.capabilities.bw,
      color: dto.capabilities.color,
      duplex: dto.capabilities.duplex,
      scan: Boolean(dto.capabilities.scan),
      xerox: Boolean(dto.capabilities.xerox),
      paperSizes: Array.from(new Set(dto.capabilities.paperSizes)),
    };

    const printer = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printer.upsert({
        where: { shopId: shop.id },
        update: {
          name: dto.name.trim(),
          modelName: dto.modelName?.trim() || null,
          capabilitiesJson: capabilitiesPayload as unknown as Prisma.InputJsonValue,
          setupStatus: PrinterSetupStatus.CONFIGURED,
        },
        create: {
          shopId: shop.id,
          name: dto.name.trim(),
          modelName: dto.modelName?.trim() || null,
          capabilitiesJson: capabilitiesPayload as unknown as Prisma.InputJsonValue,
          status: PrinterStatus.ONLINE,
          setupStatus: PrinterSetupStatus.CONFIGURED,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "PRINTER_CONFIGURED",
          metadataJson: {
            printerId: saved.id,
            name: saved.name,
            capabilities: capabilitiesPayload,
          },
        },
      });

      return saved;
    });

    return {
      id: printer.id,
      shopId: shop.id,
      name: printer.name,
      modelName: printer.modelName,
      status: printer.status,
      setupStatus: printer.setupStatus,
      capabilities: printer.capabilitiesJson,
    };
  }

  async getCurrentQr(userId: string) {
    const shop = await this.requireOwnedShop(userId);
    const shopUrl = this.buildPublicShopUrl(shop.slug);

    const [svgMarkup, pngDataUrl] = await Promise.all([
      QRCode.toString(shopUrl, {
        type: "svg",
        margin: 2,
        width: 280,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      }),
      QRCode.toDataURL(shopUrl, {
        margin: 2,
        width: 512,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      }),
    ]);

    return {
      shopId: shop.id,
      slug: shop.slug,
      shopName: shop.name,
      shopUrl,
      svgMarkup,
      pngDataUrl,
    };
  }

  private buildPublicShopUrl(slug: string): string {
    const base = (
      this.configService.get<string>("customerAppBaseUrl") ??
      "http://localhost:3000"
    ).replace(/\/$/, "");
    return `${base}/s/${encodeURIComponent(slug)}`;
  }
}
