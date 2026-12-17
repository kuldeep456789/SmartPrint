import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { PrismaService } from "@/database/prisma.service";
import type { AuthenticatedCustomerSession } from "../decorators/current-session.decorator";
import { sha256Hex } from "../utils/crypto.util";

@Injectable()
export class CustomerSessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      Request & { customerSession?: AuthenticatedCustomerSession }
    >();

    const rawHeader = request.headers["x-customer-session"];
    const token =
      typeof rawHeader === "string" ? rawHeader.trim() : undefined;

    if (!token) {
      throw new UnauthorizedException({
        code: "SESSION_REQUIRED",
        message: "Missing x-customer-session header.",
      });
    }

    const tokenHash = sha256Hex(token);
    const session = await this.prisma.customerSession.findUnique({
      where: { tokenHash },
      select: { id: true, shopId: true, expiresAt: true },
    });

    if (!session) {
      throw new UnauthorizedException({
        code: "SESSION_INVALID",
        message: "Invalid customer session token.",
      });
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: "SESSION_EXPIRED",
        message: "Customer session has expired. Please start a new session.",
      });
    }

    request.customerSession = session;
    return true;
  }
}
