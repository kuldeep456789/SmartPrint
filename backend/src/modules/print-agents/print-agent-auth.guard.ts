import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AgentStatus } from "@prisma/client";
import type { Request } from "express";
import { sha256Hex } from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import type { AuthenticatedPrintAgent } from "./current-agent.decorator";

@Injectable()
export class PrintAgentAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { printAgent?: AuthenticatedPrintAgent }>();

    const authHeader = request.headers.authorization;
    const altHeader = request.headers["x-agent-credential"];

    let credential: string | undefined;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      credential = authHeader.slice(7).trim();
    } else if (typeof altHeader === "string" && altHeader.trim().length > 0) {
      credential = altHeader.trim();
    }

    if (!credential) {
      throw new UnauthorizedException({
        code: "AGENT_CREDENTIAL_REQUIRED",
        message: "Print agent device credential is required.",
      });
    }

    const credentialHash = sha256Hex(credential);
    const agent = await this.prisma.printAgent.findUnique({
      where: { credentialHash },
      select: {
        id: true,
        shopId: true,
        printerId: true,
        status: true,
        revokedAt: true,
      },
    });

    if (!agent) {
      throw new UnauthorizedException({
        code: "AGENT_CREDENTIAL_INVALID",
        message: "Invalid print agent credential.",
      });
    }

    if (agent.status !== AgentStatus.ACTIVE || agent.revokedAt !== null) {
      throw new ForbiddenException({
        code: "AGENT_REVOKED",
        message: "This print agent credential has been revoked.",
      });
    }

    request.printAgent = {
      id: agent.id,
      shopId: agent.shopId,
      printerId: agent.printerId,
    };
    return true;
  }
}
