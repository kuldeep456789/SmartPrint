import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";

@Injectable()
export class OrderAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { orderAccessToken?: string }>();

    const authHeader = request.headers.authorization;
    const altHeader = request.headers["x-order-access-token"];

    let token: string | undefined;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (typeof altHeader === "string" && altHeader.trim().length > 0) {
      token = altHeader.trim();
    }

    if (!token) {
      throw new UnauthorizedException({
        code: "ORDER_ACCESS_TOKEN_REQUIRED",
        message:
          "Order access credential is required via Authorization Bearer token or x-order-access-token header.",
      });
    }

    request.orderAccessToken = token;
    return true;
  }
}
