import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { OrderStatus, QuoteStatus, UploadStatus } from "@prisma/client";
import { PrismaService } from "@/database/prisma.service";
import { PrintJobsService } from "@/modules/print-jobs/print-jobs.service";
import { STORAGE_ADAPTER, type StorageAdapter } from "@/modules/storage/storage.interface";

export interface CleanupSummary {
  expiredUploadsCount: number;
  deletedObjectsCount: number;
  failedDeletionsCount: number;
  expiredQuotesCount: number;
  purgedSessionsCount: number;
}

@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
    @Optional() private readonly printJobsService?: PrintJobsService
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleScheduledCleanup(): Promise<CleanupSummary> {
    const summary = await this.runCleanup();
    if (
      summary.expiredUploadsCount > 0 ||
      summary.deletedObjectsCount > 0 ||
      summary.failedDeletionsCount > 0
    ) {
      this.logger.log(
        `Cleanup run complete: expired=${summary.expiredUploadsCount}, deleted=${summary.deletedObjectsCount}, failed=${summary.failedDeletionsCount}, expiredQuotes=${summary.expiredQuotesCount}`
      );
    }
    return summary;
  }

  async runCleanup(now = new Date()): Promise<CleanupSummary> {
    await this.printJobsService?.reclaimStaleLeases(now).catch(() => undefined);

    // 1. Mark abandoned/expired uploads (skip any actively tied to a PAID order until print phase retention)
    const expiredUploads = await this.prisma.documentUpload.updateMany({
      where: {
        expiresAt: { lte: now },
        status: {
          in: [
            UploadStatus.PENDING,
            UploadStatus.UPLOADED,
            UploadStatus.VALIDATING,
            UploadStatus.VALIDATED,
          ],
        },
        printOrders: {
          none: {
            status: OrderStatus.PAID,
          },
        },
      },
      data: {
        status: UploadStatus.EXPIRED,
      },
    });

    // 2. Delete temporary objects for EXPIRED or REJECTED uploads safely & retryably
    const candidates = await this.prisma.documentUpload.findMany({
      where: {
        status: { in: [UploadStatus.EXPIRED, UploadStatus.REJECTED] },
        deletedAt: null,
      },
      select: {
        id: true,
        storageKey: true,
      },
      take: 100,
    });

    let deletedObjectsCount = 0;
    let failedDeletionsCount = 0;

    for (const item of candidates) {
      try {
        await this.storage.deleteObject(item.storageKey);
        await this.prisma.documentUpload.update({
          where: { id: item.id },
          data: {
            status: UploadStatus.DELETED,
            deletedAt: now,
          },
        });
        deletedObjectsCount += 1;
      } catch (err: unknown) {
        failedDeletionsCount += 1;
        this.logger.warn(
          `Retryable cleanup failure for upload ${item.id}: ${(err as Error).message}`
        );
      }
    }

    // 3. Expire stale quotes
    const expiredQuotes = await this.prisma.printQuote.updateMany({
      where: {
        status: QuoteStatus.VALID,
        expiresAt: { lte: now },
      },
      data: {
        status: QuoteStatus.EXPIRED,
      },
    });

    // 4. Purge expired anonymous sessions (only if no uploads remain attached)
    const purgedSessions = await this.prisma.customerSession.deleteMany({
      where: {
        expiresAt: { lte: now },
        documentUploads: { none: {} },
      },
    });

    return {
      expiredUploadsCount: expiredUploads.count,
      deletedObjectsCount,
      failedDeletionsCount,
      expiredQuotesCount: expiredQuotes.count,
      purgedSessionsCount: purgedSessions.count,
    };
  }
}
