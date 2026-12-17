import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { PrinterSetupStatus, PrinterStatus, Prisma } from "@prisma/client";
import { PrismaService } from "@/database/prisma.service";
import { ShopkeeperShopService } from "@/modules/shops/shopkeeper-shop.service";
import type { UpsertPrinterDto } from "./dto/printer.dto";

@Injectable()
export class PrintersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shopkeeperShopService: ShopkeeperShopService
  ) {}

  async getCurrentPrinter(userId: string) {
    const shop = await this.shopkeeperShopService.requireOwnedShop(userId);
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
    const shop = await this.shopkeeperShopService.requireOwnedShop(userId);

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
}
