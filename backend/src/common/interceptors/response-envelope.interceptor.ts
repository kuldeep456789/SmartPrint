import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import type { Request } from "express";
import { map, type Observable } from "rxjs";
import type { ApiSuccessResponse } from "../dto/api-response.dto";

@Injectable()
export class ResponseEnvelopeInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>
  ): Observable<ApiSuccessResponse<T>> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { correlationId?: string }>();

    return next.handle().pipe(
      map((data) => ({
        success: true as const,
        data,
        correlationId: request.correlationId ?? "",
      }))
    );
  }
}
