import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { ApiErrorResponse } from "../dto/api-response.dto";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { correlationId?: string }>();
    const correlationId = request.correlationId ?? "";

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "Internal server error";
    let code = "INTERNAL_ERROR";
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const resBody = exception.getResponse();

      if (typeof resBody === "string") {
        message = resBody;
      } else if (typeof resBody === "object" && resBody !== null) {
        const body = resBody as Record<string, unknown>;
        if (Array.isArray(body.message)) {
          message = body.message.join("; ");
          details = body.message;
        } else if (typeof body.message === "string") {
          message = body.message;
        }
        if (typeof body.code === "string") {
          code = body.code;
        } else {
          code = this.statusToCode(statusCode);
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled error [${correlationId}]: ${exception.message}`,
        exception.stack
      );
    }

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        statusCode,
        ...(details !== undefined ? { details } : {}),
      },
      correlationId,
    };

    response.status(statusCode).json(payload);
  }

  private statusToCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "BAD_REQUEST";
      case HttpStatus.UNAUTHORIZED:
        return "UNAUTHORIZED";
      case HttpStatus.FORBIDDEN:
        return "FORBIDDEN";
      case HttpStatus.NOT_FOUND:
        return "NOT_FOUND";
      case HttpStatus.CONFLICT:
        return "CONFLICT";
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return "FILE_TOO_LARGE";
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return "UNPROCESSABLE_ENTITY";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "RATE_LIMITED";
      default:
        return "HTTP_ERROR";
    }
  }
}
