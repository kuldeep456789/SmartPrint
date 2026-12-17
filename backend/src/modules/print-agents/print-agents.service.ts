import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { AgentStatus } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { generateOpaqueToken, sha256Hex } from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import { ShopkeeperShopService } from "@/modules/shops/shopkeeper-shop.service";
import type { AuthenticatedPrintAgent } from "./current-agent.decorator";
import type { AgentHeartbeatDto, EnrollPrintAgentDto } from "./dto/agent.dto";

@Injectable()
export class PrintAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shopService: ShopkeeperShopService
  ) {}

  async createPairingCode(userId: string) {
    const shop = await this.shopService.requireOwnedShop(userId);
    const printer = shop.printers[0];
    if (!printer) {
      throw new ConflictException({
        code: "PRINTER_NOT_CONFIGURED",
        message: "Configure your single shop printer before pairing a print agent.",
      });
    }

    const rawCode = `SP-${randomBytes(3).toString("hex").toUpperCase()}-${randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;
    const codeHash = sha256Hex(rawCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.printAgentEnrollment.create({
        data: {
          shopId: shop.id,
          printerId: printer.id,
          codeHash,
          createdByUserId: userId,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "AGENT_PAIRING_CODE_ISSUED",
          metadataJson: { printerId: printer.id, expiresAt: expiresAt.toISOString() },
        },
      });
    });

    return {
      pairingCode: rawCode,
      shopId: shop.id,
      printerId: printer.id,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async enrollAgent(dto: EnrollPrintAgentDto) {
    const normalizedCode = dto.pairingCode.trim().toUpperCase();
    const codeHash = sha256Hex(normalizedCode);

    const enrollment = await this.prisma.printAgentEnrollment.findUnique({
      where: { codeHash },
      include: {
        shop: { select: { id: true, name: true, slug: true } },
        printer: { select: { id: true, name: true, capabilitiesJson: true } },
      },
    });

    if (!enrollment) {
      throw new UnauthorizedException({
        code: "INVALID_PAIRING_CODE",
        message: "Invalid agent pairing code.",
      });
    }

    if (enrollment.redeemedAt !== null) {
      throw new ConflictException({
        code: "PAIRING_CODE_ALREADY_USED",
        message: "This one-time pairing code has already been redeemed.",
      });
    }

    if (enrollment.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: "PAIRING_CODE_EXPIRED",
        message: "Pairing code has expired. Generate a new pairing code in the dashboard.",
      });
    }

    const agentCredential = generateOpaqueToken(36);
    const credentialHash = sha256Hex(agentCredential);

    const created = await this.prisma.$transaction(async (tx) => {
      const redeemed = await tx.printAgentEnrollment.updateMany({
        where: { id: enrollment.id, redeemedAt: null },
        data: { redeemedAt: new Date() },
      });

      if (redeemed.count !== 1) {
        throw new ConflictException({
          code: "PAIRING_CODE_ALREADY_USED",
          message: "Pairing code was already redeemed.",
        });
      }

      const agent = await tx.printAgent.create({
        data: {
          shopId: enrollment.shopId,
          printerId: enrollment.printerId,
          credentialHash,
          status: AgentStatus.ACTIVE,
          agentVersion: dto.agentVersion,
          osInfo: dto.osInfo ?? null,
          selectedPrinterQueue: dto.selectedPrinterQueue ?? null,
          lastSeenAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: enrollment.shopId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          action: "AGENT_ENROLLED",
          metadataJson: {
            printerId: enrollment.printerId,
            agentVersion: dto.agentVersion,
          },
        },
      });

      return agent;
    });

    return {
      agentId: created.id,
      agentCredential,
      shopId: enrollment.shopId,
      shopName: enrollment.shop.name,
      shopSlug: enrollment.shop.slug,
      printerId: enrollment.printerId,
      printerName: enrollment.printer.name,
      capabilities: enrollment.printer.capabilitiesJson,
    };
  }

  async heartbeat(agent: AuthenticatedPrintAgent, dto: AgentHeartbeatDto) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.printAgent.update({
        where: { id: agent.id },
        data: {
          lastSeenAt: now,
          ...(dto.agentVersion ? { agentVersion: dto.agentVersion } : {}),
          ...(dto.osInfo ? { osInfo: dto.osInfo } : {}),
          ...(dto.selectedPrinterQueue
            ? { selectedPrinterQueue: dto.selectedPrinterQueue }
            : {}),
          lastErrorCode: dto.lastErrorCode ?? null,
        },
      });

      await tx.printer.update({
        where: { id: agent.printerId },
        data: {
          lastReportedStatus: dto.printerStatus,
          lastSeenAt: now,
        },
      });
    });

    return {
      ok: true,
      serverTime: now.toISOString(),
    };
  }

  async listAgentsForShop(userId: string) {
    const shop = await this.shopService.requireOwnedShop(userId);
    const agents = await this.prisma.printAgent.findMany({
      where: { shopId: shop.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        printerId: true,
        status: true,
        agentVersion: true,
        osInfo: true,
        selectedPrinterQueue: true,
        lastErrorCode: true,
        lastSeenAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return {
      shopId: shop.id,
      agents: agents.map((a) => ({
        ...a,
        lastSeenAt: a.lastSeenAt?.toISOString() ?? null,
        revokedAt: a.revokedAt?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  async revokeAgent(userId: string, agentId: string) {
    const shop = await this.shopService.requireOwnedShop(userId);
    const agent = await this.prisma.printAgent.findFirst({
      where: { id: agentId, shopId: shop.id },
    });

    if (!agent) {
      throw new NotFoundException({
        code: "AGENT_NOT_FOUND",
        message: "Print agent not found for this shop.",
      });
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printAgent.update({
        where: { id: agent.id },
        data: {
          status: AgentStatus.REVOKED,
          revokedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "AGENT_REVOKED",
          metadataJson: { agentId: agent.id },
        },
      });

      return saved;
    });

    return {
      agentId: updated.id,
      status: updated.status,
      revokedAt: updated.revokedAt?.toISOString() ?? null,
    };
  }
}
