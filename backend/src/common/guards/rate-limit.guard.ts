import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { RedisService } from "@/redis/redis.service";

interface WindowBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, WindowBucket>();

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly redis?: RedisService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const windowSeconds =
      this.configService.get<number>("rateLimitWindowSeconds") ?? 60;
    const maxRequests =
      this.configService.get<number>("rateLimitMaxRequests") ?? 120;

    const ip =
      request.ip ||
      (request.headers["x-forwarded-for"] as string | undefined) ||
      "unknown";
    const key = `ratelimit:${ip}:${request.method}:${request.path}`;

    // Prefer Redis coordination when REDIS_URL is configured; fall back safely in dev/test
    const redisCount = await this.redis?.incrementRateLimitWindow(
      key,
      windowSeconds
    );
    if (redisCount !== null && redisCount !== undefined) {
      if (redisCount > maxRequests) {
        throw new HttpException(
          {
            code: "RATE_LIMITED",
            message:
              "Too many requests. Please slow down and try again shortly.",
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
      return true;
    }

    const windowMs = windowSeconds * 1000;
    const now = Date.now();

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (this.buckets.size > 10000) {
        for (const [k, v] of this.buckets.entries()) {
          if (v.resetAt <= now) this.buckets.delete(k);
        }
      }
      return true;
    }

    if (existing.count >= maxRequests) {
      throw new HttpException(
        {
          code: "RATE_LIMITED",
          message: "Too many requests. Please slow down and try again shortly.",
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    existing.count += 1;
    return true;
  }
}
