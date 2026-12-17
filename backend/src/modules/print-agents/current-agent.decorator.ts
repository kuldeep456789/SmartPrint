import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export interface AuthenticatedPrintAgent {
  id: string;
  shopId: string;
  printerId: string;
}

export const CurrentPrintAgent = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrintAgent => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { printAgent?: AuthenticatedPrintAgent }>();
    return request.printAgent!;
  }
);
