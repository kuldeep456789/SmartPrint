import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export interface AuthenticatedShopkeeper {
  userId: string;
  email: string;
  fullName: string;
}

export const CurrentShopkeeper = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedShopkeeper => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { shopkeeperUser?: AuthenticatedShopkeeper }>();
    return request.shopkeeperUser!;
  }
);
