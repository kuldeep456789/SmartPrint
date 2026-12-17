import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export const CorrelationId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<Request & { correlationId?: string }>();
    return request.correlationId ?? "";
  }
);
