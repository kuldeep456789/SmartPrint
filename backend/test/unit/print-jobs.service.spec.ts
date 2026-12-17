import { PrintJobStatus } from "@prisma/client";
import { canTransitionPrintJob } from "../../src/modules/print-jobs/print-job-state-machine";
import { PrintJobsService } from "../../src/modules/print-jobs/print-jobs.service";
import type { ConfigService } from "@nestjs/config";
import type { PrismaService } from "../../src/database/prisma.service";
import type { StorageAdapter } from "../../src/modules/storage/storage.interface";

describe("PrintJobStateMachine & PrintJobsService", () => {
  it("prevents blind requeue after spooler submission", () => {
    expect(
      canTransitionPrintJob(PrintJobStatus.LEASED, PrintJobStatus.QUEUED, false)
    ).toBe(true);
    expect(
      canTransitionPrintJob(PrintJobStatus.LEASED, PrintJobStatus.QUEUED, true)
    ).toBe(false);
    expect(
      canTransitionPrintJob(
        PrintJobStatus.SENT_TO_PRINTER,
        PrintJobStatus.RETRY_WAIT,
        true
      )
    ).toBe(false);
  });

  it("reclaims stale pre-spooler leases and terminates post-spooler timeouts safely", async () => {
    const staleJobs = [
      {
        id: "job_pre",
        attemptCount: 1,
        maxAttempts: 3,
        spoolerSubmitted: false,
        leaseAttemptId: "att_1",
      },
      {
        id: "job_post",
        attemptCount: 1,
        maxAttempts: 3,
        spoolerSubmitted: true,
        leaseAttemptId: "att_2",
      },
    ];

    const updatedJobs: Array<{ id: string; status: PrintJobStatus }> = [];
    const prisma = {
      printJob: {
        findMany: jest.fn().mockResolvedValue(staleJobs),
        update: jest.fn().mockImplementation(async ({ where, data }) => {
          updatedJobs.push({ id: where.id, status: data.status });
          return { id: where.id, ...data };
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      printJobEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(prisma)
      ),
    } as unknown as PrismaService;

    const config = { get: jest.fn() } as unknown as ConfigService;
    const storage = {} as StorageAdapter;

    const service = new PrintJobsService(prisma, config, storage);
    const summary = await service.reclaimStaleLeases(new Date());

    expect(summary.reclaimedCount).toBe(1);
    expect(summary.failedReconcileCount).toBe(1);
    expect(updatedJobs).toEqual([
      { id: "job_pre", status: PrintJobStatus.QUEUED },
      { id: "job_post", status: PrintJobStatus.FAILED },
    ]);
  });
});
