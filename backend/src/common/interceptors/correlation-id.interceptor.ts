import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type { Observable } from "rxjs";

@Injectable()
export class CorrelationIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { correlationId?: string }>();
    const response = http.getResponse<Response>();

    const headerValue = request.headers["x-correlation-id"];
    const correlationId =
      typeof headerValue === "string" && headerValue.trim().length > 0
        ? headerValue.trim().slice(0, 64)
        : randomUUID();

    request.correlationId = correlationId;
    response.setHeader("x-correlation-id", correlationId);

    return next.handle();
  }
}
