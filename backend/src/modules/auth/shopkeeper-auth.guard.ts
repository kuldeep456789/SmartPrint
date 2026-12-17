import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ShopkeeperAccountStatus } from "@prisma/client";
import type { Request } from "express";
import { PrismaService } from "@/database/prisma.service";
import type { AuthenticatedShopkeeper } from "./current-shopkeeper.decorator";
import { ShopkeeperAuthService } from "./shopkeeper-auth.service";

@Injectable()
export class ShopkeeperAuthGuard implements CanActivate {
  constructor(
    private readonly authService: ShopkeeperAuthService,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { shopkeeperUser?: AuthenticatedShopkeeper }>();

    const authHeader = request.headers.authorization;
    if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedException({
        code: "SHOPKEEPER_AUTH_REQUIRED",
        message: "Authorization Bearer token is required.",
      });
    }

    const token = authHeader.slice(7).trim();
    const payload = this.authService.verifyAccessToken(token);

    const user = await this.prisma.shopkeeperUser.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, fullName: true, accountStatus: true },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: "SHOPKEEPER_USER_NOT_FOUND",
        message: "Shopkeeper user no longer exists.",
      });
    }

    if (user.accountStatus !== ShopkeeperAccountStatus.ACTIVE) {
      throw new ForbiddenException({
        code: "ACCOUNT_SUSPENDED",
        message: "Shopkeeper account is suspended.",
      });
    }

    request.shopkeeperUser = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
    };
    return true;
  }
}
