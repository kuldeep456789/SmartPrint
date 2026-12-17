import { Controller, Get, Optional } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "@/database/prisma.service";
import { RedisService } from "@/redis/redis.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService
  ) {}

  @Get()
  @ApiOperation({ summary: "Service, PostgreSQL, and Redis health check" })
  async check() {
    let database = "up";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = "unreachable";
    }

    const redisStatus = this.redis ? await this.redis.ping() : "disabled";

    return {
      status: database === "up" ? "ok" : "degraded",
      service: "smartprint-api",
      database,
      redis: redisStatus,
      timestamp: new Date().toISOString(),
    };
  }
}
