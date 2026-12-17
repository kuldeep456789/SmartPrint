import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.configService.get<string>("redisUrl");
    if (!redisUrl) {
      return;
    }

    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
    });

    this.client.on("error", (err) => {
      this.logger.warn(`Redis connection notice: ${err.message}`);
    });
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async ping(): Promise<"up" | "disabled" | "unreachable"> {
    if (!this.client) return "disabled";
    try {
      const pong = await this.client.ping();
      return pong === "PONG" ? "up" : "unreachable";
    } catch {
      return "unreachable";
    }
  }

  async incrementRateLimitWindow(
    key: string,
    windowSeconds: number
  ): Promise<number | null> {
    if (!this.client) return null;
    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      return count;
    } catch {
      return null;
    }
  }
}
