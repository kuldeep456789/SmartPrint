import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ShopStatus } from "@prisma/client";
import { generateOpaqueToken, sha256Hex } from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {}

  async createSession(shopSlug: string) {
    const normalized = shopSlug.trim().toLowerCase();
    const shop = await this.prisma.shop.findUnique({
      where: { slug: normalized },
      select: { id: true, slug: true, status: true },
    });

    if (!shop) {
      throw new NotFoundException({
        code: "SHOP_NOT_FOUND",
        message: `Shop "${shopSlug}" was not found.`,
      });
    }

    if (shop.status !== ShopStatus.ACTIVE) {
      throw new ConflictException({
        code: "SHOP_INACTIVE",
        message: "Cannot start a customer session for an inactive shop.",
      });
    }

    const ttlMinutes =
      this.configService.get<number>("customerSessionTtlMinutes") ?? 60;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const sessionToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(sessionToken);

    const created = await this.prisma.customerSession.create({
      data: {
        shopId: shop.id,
        tokenHash,
        expiresAt,
      },
      select: {
        id: true,
        shopId: true,
        expiresAt: true,
      },
    });

    return {
      sessionId: created.id,
      shopId: created.shopId,
      shopSlug: shop.slug,
      sessionToken,
      expiresAt: created.expiresAt.toISOString(),
    };
  }
}
