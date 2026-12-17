import { UploadStatus } from "@prisma/client";
import type { PrismaService } from "../../src/database/prisma.service";
import { CleanupService } from "../../src/modules/cleanup/cleanup.service";
import type { StorageAdapter } from "../../src/modules/storage/storage.interface";

describe("CleanupService", () => {
  it("expires stale uploads, deletes temporary objects, and marks DELETED", async () => {
    const storageDelete = jest.fn().mockResolvedValue(undefined);
    const updateUpload = jest.fn().mockResolvedValue({});

    const prisma = {
      documentUpload: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        findMany: jest.fn().mockResolvedValue([
          { id: "upl_1", storageKey: "uploads/shop_1/a.pdf" },
          { id: "upl_2", storageKey: "uploads/shop_1/b.pdf" },
        ]),
        update: updateUpload,
      },
      printQuote: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      customerSession: {
        deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
      },
    } as unknown as PrismaService;

    const storage = {
      deleteObject: storageDelete,
    } as unknown as StorageAdapter;

    const service = new CleanupService(prisma, storage);
    const summary = await service.runCleanup(new Date());

    expect(summary.expiredUploadsCount).toBe(2);
    expect(summary.deletedObjectsCount).toBe(2);
    expect(summary.failedDeletionsCount).toBe(0);
    expect(summary.expiredQuotesCount).toBe(1);
    expect(summary.purgedSessionsCount).toBe(3);

    expect(storageDelete).toHaveBeenCalledTimes(2);
    expect(updateUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "upl_1" },
        data: expect.objectContaining({ status: UploadStatus.DELETED }),
      })
    );
  });

  it("keeps failed deletions retryable without marking DELETED", async () => {
    const storageDelete = jest
      .fn()
      .mockRejectedValueOnce(new Error("Transient storage error"))
      .mockResolvedValueOnce(undefined);
    const updateUpload = jest.fn().mockResolvedValue({});

    const prisma = {
      documentUpload: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([
          { id: "upl_fail", storageKey: "uploads/shop_1/fail.pdf" },
          { id: "upl_ok", storageKey: "uploads/shop_1/ok.pdf" },
        ]),
        update: updateUpload,
      },
      printQuote: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      customerSession: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    } as unknown as PrismaService;

    const storage = {
      deleteObject: storageDelete,
    } as unknown as StorageAdapter;

    const service = new CleanupService(prisma, storage);
    const summary = await service.runCleanup(new Date());

    expect(summary.deletedObjectsCount).toBe(1);
    expect(summary.failedDeletionsCount).toBe(1);
    expect(updateUpload).toHaveBeenCalledTimes(1);
    expect(updateUpload).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "upl_ok" } })
    );
  });
});
