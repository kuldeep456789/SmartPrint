import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export interface AuthenticatedCustomerSession {
  id: string;
  shopId: string;
  expiresAt: Date;
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedCustomerSession => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { customerSession?: AuthenticatedCustomerSession }>();
    return request.customerSession!;
  }
);
