import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OrderStatus, PrintJobStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { signHmacSha256, verifyHmacSha256 } from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import { STORAGE_ADAPTER, type StorageAdapter } from "@/modules/storage/storage.interface";
import type { AuthenticatedPrintAgent } from "@/modules/print-agents/current-agent.decorator";
import type {
  AgentJobFailedDto,
  AgentJobProgressDto,
  AgentJobSucceededDto,
} from "@/modules/print-agents/dto/agent.dto";
import {
  canTransitionPrintJob,
  computeRetryDelayMs,
} from "./print-job-state-machine";

interface JobDownloadTokenPayload {
  jobId: string;
  agentId: string;
  attemptId: string;
  exp: number;
}

const DEFAULT_LEASE_SECONDS = 120;

@Injectable()
export class PrintJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter
  ) {}

  private getSigningSecret(): string {
    return this.configService.get<string>("storageSigningSecret") ?? "";
  }

  private getApiBaseUrl(): string {
    return (
      this.configService.get<string>("apiPublicBaseUrl") ??
      "http://localhost:4000"
    ).replace(/\/$/, "");
  }

  private createScopedDownloadUrl(
    jobId: string,
    agentId: string,
    attemptId: string,
    ttlSeconds = DEFAULT_LEASE_SECONDS
  ): string {
    const payload: JobDownloadTokenPayload = {
      jobId,
      agentId,
      attemptId,
      exp: Date.now() + ttlSeconds * 1000,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64url"
    );
    const sig = signHmacSha256(encoded, this.getSigningSecret());
    const token = `${encoded}.${sig}`;
    return `${this.getApiBaseUrl()}/api/v1/print-agents/jobs/${encodeURIComponent(
      jobId
    )}/download?token=${encodeURIComponent(token)}`;
  }

  private verifyDownloadToken(
    token: string,
    expectedJobId: string,
    expectedAgentId: string
  ): JobDownloadTokenPayload {
    const parts = token.split(".");
    if (parts.length !== 2) {
      throw new ForbiddenException({
        code: "INVALID_DOWNLOAD_TOKEN",
        message: "Malformed job download token.",
      });
    }
    const [encoded, sig] = parts;
    if (!verifyHmacSha256(encoded, sig, this.getSigningSecret())) {
      throw new ForbiddenException({
        code: "INVALID_DOWNLOAD_SIGNATURE",
        message: "Invalid job download signature.",
      });
    }
    let payload: JobDownloadTokenPayload;
    try {
      payload = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8")
      ) as JobDownloadTokenPayload;
    } catch {
      throw new ForbiddenException({
        code: "INVALID_DOWNLOAD_TOKEN",
        message: "Unreadable job download token.",
      });
    }

    if (
      payload.jobId !== expectedJobId ||
      payload.agentId !== expectedAgentId
    ) {
      throw new ForbiddenException({
        code: "DOWNLOAD_TOKEN_MISMATCH",
        message: "Download token is not scoped to this job and agent.",
      });
    }
    if (payload.exp <= Date.now()) {
      throw new ForbiddenException({
        code: "DOWNLOAD_TOKEN_EXPIRED",
        message: "Short-lived download URL has expired.",
      });
    }
    return payload;
  }

  async createJobForPaidOrder(orderId: string) {
    const existing = await this.prisma.printJob.findUnique({
      where: { orderId },
    });
    if (existing) {
      return existing;
    }

    const order = await this.prisma.printOrder.findUnique({
      where: { id: orderId },
      include: {
        shop: {
          include: {
            printers: { take: 1 },
          },
        },
      },
    });

    if (!order || order.status !== OrderStatus.PAID) {
      return null;
    }

    const printer = order.shop.printers[0];
    if (!printer) {
      return null;
    }

    return this.prisma.$transaction(async (tx) => {
      const again = await tx.printJob.findUnique({ where: { orderId } });
      if (again) return again;

      const job = await tx.printJob.create({
        data: {
          orderId: order.id,
          shopId: order.shopId,
          printerId: printer.id,
          status: PrintJobStatus.QUEUED,
          attemptCount: 0,
          maxAttempts: 3,
          availableAt: new Date(),
        },
      });

      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: PrintJobStatus.QUEUED,
          actorType: "SYSTEM",
          note: "Durable print job created after order eligibility confirmation.",
        },
      });

      return job;
    });
  }

  async cancelJobForOrder(orderId: string, reason: string) {
    const job = await this.prisma.printJob.findUnique({
      where: { orderId },
    });
    if (!job) return null;

    if (
      !canTransitionPrintJob(
        job.status,
        PrintJobStatus.CANCELLED,
        job.spoolerSubmitted
      ) ||
      job.spoolerSubmitted
    ) {
      return job;
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.printJob.update({
        where: { id: job.id },
        data: {
          status: PrintJobStatus.CANCELLED,
          cancelledAt: new Date(),
          leaseOwnerAgentId: null,
          leaseAttemptId: null,
          leaseExpiresAt: null,
        },
      });

      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: PrintJobStatus.CANCELLED,
          actorType: "SHOPKEEPER",
          note: reason,
        },
      });

      return updated;
    });
  }

  async reclaimStaleLeases(now = new Date(), scope?: { shopId: string; printerId: string }) {
    const staleJobs = await this.prisma.printJob.findMany({
      where: {
        status: { in: [PrintJobStatus.LEASED, PrintJobStatus.DOWNLOADING] },
        leaseExpiresAt: { lte: now },
        ...(scope
          ? { shopId: scope.shopId, printerId: scope.printerId }
          : {}),
      },
    });

    let reclaimedCount = 0;
    let failedReconcileCount = 0;

    for (const job of staleJobs) {
      await this.prisma.$transaction(async (tx) => {
        if (job.spoolerSubmitted || job.attemptCount >= job.maxAttempts) {
          await tx.printJob.update({
            where: { id: job.id },
            data: {
              status: PrintJobStatus.FAILED,
              leaseOwnerAgentId: null,
              leaseAttemptId: null,
              leaseExpiresAt: null,
              lastErrorCode: job.spoolerSubmitted
                ? "SPOOLER_TIMEOUT_RECONCILE_REQUIRED"
                : "MAX_ATTEMPTS_EXHAUSTED",
              lastErrorMessage: job.spoolerSubmitted
                ? "Lease expired after spooler submission; manual check required to avoid duplicate print."
                : "Maximum print lease attempts exhausted.",
            },
          });

          await tx.printJobEvent.create({
            data: {
              printJobId: job.id,
              status: PrintJobStatus.FAILED,
              attemptId: job.leaseAttemptId,
              actorType: "SYSTEM",
              errorCode: job.spoolerSubmitted
                ? "SPOOLER_TIMEOUT_RECONCILE_REQUIRED"
                : "MAX_ATTEMPTS_EXHAUSTED",
              note: "Stale lease terminated without reprint.",
            },
          });
          failedReconcileCount += 1;
        } else {
          await tx.printJob.update({
            where: { id: job.id },
            data: {
              status: PrintJobStatus.QUEUED,
              availableAt: now,
              leaseOwnerAgentId: null,
              leaseAttemptId: null,
              leaseExpiresAt: null,
              lastErrorCode: "LEASE_EXPIRED_RECLAIMED",
            },
          });

          await tx.printJobEvent.create({
            data: {
              printJobId: job.id,
              status: PrintJobStatus.QUEUED,
              attemptId: job.leaseAttemptId,
              actorType: "SYSTEM",
              errorCode: "LEASE_EXPIRED_RECLAIMED",
              note: "Stale lease reclaimed safely before spooler submission.",
            },
          });
          reclaimedCount += 1;
        }
      });
    }

    // Also promote due RETRY_WAIT jobs to QUEUED
    await this.prisma.printJob.updateMany({
      where: {
        status: PrintJobStatus.RETRY_WAIT,
        availableAt: { lte: now },
        ...(scope
          ? { shopId: scope.shopId, printerId: scope.printerId }
          : {}),
      },
      data: {
        status: PrintJobStatus.QUEUED,
      },
    });

    return { reclaimedCount, failedReconcileCount };
  }

  async claimNextJob(agent: AuthenticatedPrintAgent) {
    const now = new Date();
    await this.reclaimStaleLeases(now, {
      shopId: agent.shopId,
      printerId: agent.printerId,
    });

    const candidate = await this.prisma.printJob.findFirst({
      where: {
        shopId: agent.shopId,
        printerId: agent.printerId,
        status: PrintJobStatus.QUEUED,
        availableAt: { lte: now },
      },
      orderBy: { createdAt: "asc" },
      include: {
        order: {
          include: {
            upload: {
              select: {
                id: true,
                originalSizeBytes: true,
                pageCount: true,
              },
            },
            quote: {
              select: {
                optionsJson: true,
                copies: true,
              },
            },
          },
        },
      },
    });

    if (!candidate) {
      return { job: null };
    }

    if (candidate.order.status !== OrderStatus.PAID) {
      return { job: null };
    }

    const attemptId = randomUUID();
    const leaseExpiresAt = new Date(
      now.getTime() + DEFAULT_LEASE_SECONDS * 1000
    );

    const leased = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.printJob.updateMany({
        where: {
          id: candidate.id,
          status: PrintJobStatus.QUEUED,
        },
        data: {
          status: PrintJobStatus.LEASED,
          attemptCount: candidate.attemptCount + 1,
          leaseOwnerAgentId: agent.id,
          leaseAttemptId: attemptId,
          leaseExpiresAt,
        },
      });

      if (claimed.count !== 1) {
        return null;
      }

      await tx.printJobEvent.create({
        data: {
          printJobId: candidate.id,
          status: PrintJobStatus.LEASED,
          attemptId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          note: `Attempt #${candidate.attemptCount + 1} leased to agent.`,
        },
      });

      return tx.printJob.findUnique({ where: { id: candidate.id } });
    });

    if (!leased) {
      return { job: null };
    }

    const downloadUrl = this.createScopedDownloadUrl(
      leased.id,
      agent.id,
      attemptId,
      DEFAULT_LEASE_SECONDS
    );

    const maxPdfMb = this.configService.get<number>("maxPdfSizeMb") ?? 50;

    return {
      job: {
        jobId: leased.id,
        orderId: candidate.order.id,
        orderCode: candidate.order.orderCode,
        attemptId,
        attemptNumber: leased.attemptCount,
        leaseExpiresAt: leaseExpiresAt.toISOString(),
        pageCount: candidate.order.upload.pageCount,
        expectedSizeBytes: candidate.order.upload.originalSizeBytes,
        maxSizeBytes: maxPdfMb * 1024 * 1024,
        printOptions: candidate.order.quote.optionsJson,
        downloadUrl,
      },
    };
  }

  private async requireLeasedJob(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    attemptId: string
  ) {
    const job = await this.prisma.printJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new NotFoundException({
        code: "PRINT_JOB_NOT_FOUND",
        message: "Print job not found.",
      });
    }

    if (job.shopId !== agent.shopId || job.printerId !== agent.printerId) {
      throw new ForbiddenException({
        code: "PRINT_JOB_FORBIDDEN",
        message: "Agent is not authorized for this shop/printer job.",
      });
    }

    if (job.leaseOwnerAgentId !== agent.id || job.leaseAttemptId !== attemptId) {
      throw new ConflictException({
        code: "STALE_JOB_ATTEMPT",
        message: "Job lease owner or attemptId is no longer active.",
      });
    }

    return job;
  }

  async getJobPdfBytes(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    token: string
  ): Promise<Buffer> {
    if (!token) {
      throw new ForbiddenException({
        code: "MISSING_DOWNLOAD_TOKEN",
        message: "Short-lived download token is required.",
      });
    }
    const payload = this.verifyDownloadToken(token, jobId, agent.id);
    await this.requireLeasedJob(agent, jobId, payload.attemptId);

    const jobWithUpload = await this.prisma.printJob.findUnique({
      where: { id: jobId },
      include: {
        order: {
          include: {
            upload: { select: { storageKey: true } },
          },
        },
      },
    });

    if (!jobWithUpload?.order?.upload?.storageKey) {
      throw new NotFoundException({
        code: "JOB_DOCUMENT_NOT_FOUND",
        message: "Document for this print job is no longer available.",
      });
    }

    return this.storage.readObjectBytes(jobWithUpload.order.upload.storageKey);
  }

  async markStarted(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    attemptId: string
  ) {
    const job = await this.requireLeasedJob(agent, jobId, attemptId);

    if (job.status === PrintJobStatus.DOWNLOADING) {
      return { jobId: job.id, status: job.status, idempotentReplay: true };
    }

    if (!canTransitionPrintJob(job.status, PrintJobStatus.DOWNLOADING)) {
      throw new ConflictException({
        code: "INVALID_JOB_TRANSITION",
        message: `Cannot transition job from ${job.status} to DOWNLOADING.`,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printJob.update({
        where: { id: job.id },
        data: { status: PrintJobStatus.DOWNLOADING },
      });
      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: PrintJobStatus.DOWNLOADING,
          attemptId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          note: "Agent started downloading and validating PDF.",
        },
      });
      return saved;
    });

    return { jobId: updated.id, status: updated.status };
  }

  async reportProgress(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    dto: AgentJobProgressDto
  ) {
    const job = await this.requireLeasedJob(agent, jobId, dto.attemptId);
    const targetStatus =
      dto.stage === "SENT_TO_PRINTER"
        ? PrintJobStatus.SENT_TO_PRINTER
        : PrintJobStatus.DOWNLOADING;

    if (job.status === targetStatus) {
      return { jobId: job.id, status: job.status, idempotentReplay: true };
    }

    if (!canTransitionPrintJob(job.status, targetStatus)) {
      throw new ConflictException({
        code: "INVALID_JOB_TRANSITION",
        message: `Cannot transition job from ${job.status} to ${targetStatus}.`,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printJob.update({
        where: { id: job.id },
        data: {
          status: targetStatus,
          ...(targetStatus === PrintJobStatus.SENT_TO_PRINTER
            ? { spoolerSubmitted: true }
            : {}),
        },
      });

      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: targetStatus,
          attemptId: dto.attemptId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          note:
            dto.note ??
            (targetStatus === PrintJobStatus.SENT_TO_PRINTER
              ? "Submitted document to Windows print spooler."
              : "Downloading document."),
        },
      });

      return saved;
    });

    return { jobId: updated.id, status: updated.status };
  }

  async markSucceeded(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    dto: AgentJobSucceededDto
  ) {
    const job = await this.requireLeasedJob(agent, jobId, dto.attemptId);

    if (job.status === PrintJobStatus.COMPLETED) {
      return { jobId: job.id, status: job.status, idempotentReplay: true };
    }

    // Allow LEASED/DOWNLOADING -> SENT_TO_PRINTER -> COMPLETED or SENT_TO_PRINTER -> COMPLETED
    if (
      job.status !== PrintJobStatus.SENT_TO_PRINTER &&
      job.status !== PrintJobStatus.DOWNLOADING &&
      job.status !== PrintJobStatus.LEASED
    ) {
      throw new ConflictException({
        code: "INVALID_JOB_TRANSITION",
        message: `Cannot complete job from state ${job.status}.`,
      });
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printJob.update({
        where: { id: job.id },
        data: {
          status: PrintJobStatus.COMPLETED,
          spoolerSubmitted: true,
          completedAt: now,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
      });

      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: PrintJobStatus.COMPLETED,
          attemptId: dto.attemptId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          note:
            dto.note ??
            `Submitted to Windows print spooler${dto.spoolerJobId ? ` (spoolerJobId=${dto.spoolerJobId})` : ""}. Spooler acceptance does not verify physical paper output.`,
        },
      });

      return saved;
    });

    return {
      jobId: updated.id,
      status: updated.status,
      completedAt: updated.completedAt?.toISOString() ?? null,
    };
  }

  async markFailed(
    agent: AuthenticatedPrintAgent,
    jobId: string,
    dto: AgentJobFailedDto
  ) {
    const job = await this.requireLeasedJob(agent, jobId, dto.attemptId);

    if (
      job.status === PrintJobStatus.FAILED ||
      job.status === PrintJobStatus.RETRY_WAIT
    ) {
      return { jobId: job.id, status: job.status, idempotentReplay: true };
    }

    const spoolerSubmitted = Boolean(job.spoolerSubmitted || dto.spoolerSubmitted);
    const shouldRetry =
      dto.retryable &&
      !spoolerSubmitted &&
      job.attemptCount < job.maxAttempts;

    const nextStatus = shouldRetry
      ? PrintJobStatus.RETRY_WAIT
      : PrintJobStatus.FAILED;

    if (!canTransitionPrintJob(job.status, nextStatus, spoolerSubmitted)) {
      throw new ConflictException({
        code: "INVALID_JOB_TRANSITION",
        message: `Cannot transition job from ${job.status} to ${nextStatus}.`,
      });
    }

    const nextAvailableAt = shouldRetry
      ? new Date(Date.now() + computeRetryDelayMs(job.attemptCount))
      : job.availableAt;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printJob.update({
        where: { id: job.id },
        data: {
          status: nextStatus,
          spoolerSubmitted,
          availableAt: nextAvailableAt,
          leaseOwnerAgentId: null,
          leaseAttemptId: null,
          leaseExpiresAt: null,
          lastErrorCode: dto.errorCode,
          lastErrorMessage: dto.errorMessage?.slice(0, 240) ?? null,
        },
      });

      await tx.printJobEvent.create({
        data: {
          printJobId: job.id,
          status: nextStatus,
          attemptId: dto.attemptId,
          actorType: "PRINT_AGENT",
          actorId: agent.id,
          errorCode: dto.errorCode,
          note:
            dto.errorMessage ??
            (shouldRetry
              ? `Scheduled retry after ${dto.errorCode}.`
              : `Job failed (${dto.errorCode}).`),
        },
      });

      await tx.printAgent.update({
        where: { id: agent.id },
        data: { lastErrorCode: dto.errorCode },
      });

      return saved;
    });

    return {
      jobId: updated.id,
      status: updated.status,
      retryScheduledAt: shouldRetry ? nextAvailableAt.toISOString() : null,
    };
  }
}
