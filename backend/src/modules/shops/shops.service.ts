import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { ColorMode, PaperSize, PrinterStatus, ShopStatus } from "@prisma/client";
import { PrismaService } from "@/database/prisma.service";

export interface ShopCapabilitiesDto {
  bw: boolean;
  color: boolean;
  duplex: boolean;
  scan: boolean;
  xerox: boolean;
  paperSizes: PaperSize[];
}

export interface ShopPublicProfileDto {
  id: string;
  slug: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  status: ShopStatus;
  rating: number;
  completedOrdersLabel: string;
  bannerImageUrl: string;
  counterCodeHint: string;
  services: ShopCapabilitiesDto;
}

export interface ShopPricingResponseDto {
  shopId: string;
  slug: string;
  status: ShopStatus;
  currency: "INR";
  pricingVersion: number;
  services: ShopCapabilitiesDto;
  pricing: Record<PaperSize, Record<ColorMode, number>>;
  rates: Array<{
    paperSize: PaperSize;
    colorMode: ColorMode;
    pricePerPagePaise: number;
    version: number;
  }>;
}

@Injectable()
export class ShopsService {
  constructor(private readonly prisma: PrismaService) {}

  private aggregateCapabilities(
    printers: Array<{ capabilitiesJson: unknown; status: PrinterStatus }>
  ): ShopCapabilitiesDto {
    const activePrinters = printers.filter(
      (p) => p.status !== PrinterStatus.OFFLINE
    );
    const source = activePrinters.length > 0 ? activePrinters : printers;

    let bw = false;
    let color = false;
    let duplex = false;
    let scan = false;
    let xerox = false;
    const sizeSet = new Set<PaperSize>();

    for (const printer of source) {
      const caps = (printer.capabilitiesJson ?? {}) as Record<string, unknown>;
      if (caps.bw === true) bw = true;
      if (caps.color === true) color = true;
      if (caps.duplex === true) duplex = true;
      if (caps.scan === true) scan = true;
      if (caps.xerox === true) xerox = true;
      if (Array.isArray(caps.paperSizes)) {
        for (const s of caps.paperSizes) {
          if (s === "A4" || s === "A3") {
            sizeSet.add(s);
          }
        }
      }
    }

    return {
      bw,
      color,
      duplex,
      scan,
      xerox,
      paperSizes: Array.from(sizeSet),
    };
  }

  async getPublicShopBySlug(slug: string): Promise<ShopPublicProfileDto> {
    const normalized = slug.trim().toLowerCase();
    const shop = await this.prisma.shop.findUnique({
      where: { slug: normalized },
      include: {
        printers: {
          select: { capabilitiesJson: true, status: true },
        },
      },
    });

    if (!shop) {
      throw new NotFoundException({
        code: "SHOP_NOT_FOUND",
        message: `No shop found for slug "${slug}".`,
      });
    }

    return {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      addressLine: shop.addressLine,
      city: shop.city,
      state: shop.state,
      status: shop.status,
      rating: shop.rating,
      completedOrdersLabel: shop.completedOrdersLabel,
      bannerImageUrl: shop.bannerImageUrl,
      counterCodeHint: shop.counterCodeHint,
      services: this.aggregateCapabilities(shop.printers),
    };
  }

  async getShopPricingBySlug(slug: string): Promise<ShopPricingResponseDto> {
    const normalized = slug.trim().toLowerCase();
    const shop = await this.prisma.shop.findUnique({
      where: { slug: normalized },
      include: {
        printers: {
          select: { capabilitiesJson: true, status: true },
        },
        pricing: {
          where: { active: true },
        },
      },
    });

    if (!shop) {
      throw new NotFoundException({
        code: "SHOP_NOT_FOUND",
        message: `No shop found for slug "${slug}".`,
      });
    }

    const pricingMatrix: Record<PaperSize, Record<ColorMode, number>> = {
      A4: { BW: 0, COLOR: 0 },
      A3: { BW: 0, COLOR: 0 },
    };

    let maxVersion = 1;
    for (const row of shop.pricing) {
      pricingMatrix[row.paperSize][row.colorMode] = row.pricePerPagePaise;
      if (row.version > maxVersion) maxVersion = row.version;
    }

    return {
      shopId: shop.id,
      slug: shop.slug,
      status: shop.status,
      currency: "INR",
      pricingVersion: maxVersion,
      services: this.aggregateCapabilities(shop.printers),
      pricing: pricingMatrix,
      rates: shop.pricing.map((r) => ({
        paperSize: r.paperSize,
        colorMode: r.colorMode,
        pricePerPagePaise: r.pricePerPagePaise,
        version: r.version,
      })),
    };
  }

  async assertShopActiveById(shopId: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        printers: { select: { capabilitiesJson: true, status: true } },
        pricing: { where: { active: true } },
      },
    });

    if (!shop) {
      throw new NotFoundException({
        code: "SHOP_NOT_FOUND",
        message: "Shop not found.",
      });
    }

    if (shop.status !== ShopStatus.ACTIVE) {
      throw new ConflictException({
        code: "SHOP_INACTIVE",
        message: "This shop is not currently accepting print orders.",
      });
    }

    return {
      shop,
      capabilities: this.aggregateCapabilities(shop.printers),
    };
  }
}
