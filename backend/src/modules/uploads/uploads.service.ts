import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { UploadStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import * as path from "node:path";
import type { AuthenticatedCustomerSession } from "@/common/decorators/current-session.decorator";
import { PrismaService } from "@/database/prisma.service";
import { STORAGE_ADAPTER, type StorageAdapter } from "@/modules/storage/storage.interface";
import { ShopsService } from "@/modules/shops/shops.service";
import type { CreateUploadIntentDto } from "./dto/create-upload.dto";
import { PdfParserService } from "./pdf-parser.service";

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly shopsService: ShopsService,
    private readonly pdfParser: PdfParserService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter
  ) {}

  private getMaxPdfBytes(): number {
    const mb = this.configService.get<number>("maxPdfSizeMb") ?? 50;
    return mb * 1024 * 1024;
  }

  private sanitizeDisplayFilename(rawName: string): string {
    const base = path.basename(rawName).replace(/[\u0000-\u001f\u007f]/g, "");
    return base.slice(0, 120) || "document.pdf";
  }

  async createUploadIntent(
    session: AuthenticatedCustomerSession,
    dto: CreateUploadIntentDto
  ) {
    await this.shopsService.assertShopActiveById(session.shopId);

    const maxBytes = this.getMaxPdfBytes();
    if (dto.fileSizeBytes > maxBytes) {
      throw new PayloadTooLargeException({
        code: "FILE_TOO_LARGE",
        message: `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      });
    }

    const ttlMinutes =
      this.configService.get<number>("uploadIntentTtlMinutes") ?? 30;
    const ttlSeconds = ttlMinutes * 60;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const objectId = randomUUID();
    const storageKey = `uploads/${session.shopId}/${objectId}.pdf`;
    const safeFilename = this.sanitizeDisplayFilename(dto.fileName);

    const upload = await this.prisma.documentUpload.create({
      data: {
        shopId: session.shopId,
        sessionId: session.id,
        storageKey,
        originalFilename: safeFilename,
        mimeType: "application/pdf",
        originalSizeBytes: dto.fileSizeBytes,
        status: UploadStatus.PENDING,
        expiresAt,
      },
      select: {
        id: true,
        status: true,
        expiresAt: true,
      },
    });

    const signed = await this.storage.createSignedUploadUrl({
      storageKey,
      contentType: "application/pdf",
      maxBytes,
      ttlSeconds: Math.min(ttlSeconds, 900),
    });

    return {
      uploadId: upload.id,
      status: upload.status,
      uploadUrl: signed.url,
      method: signed.method,
      maxSizeBytes: maxBytes,
      expiresAt: upload.expiresAt.toISOString(),
    };
  }

  async finalizeUpload(
    session: AuthenticatedCustomerSession,
    uploadId: string
  ) {
    const upload = await this.prisma.documentUpload.findUnique({
      where: { id: uploadId },
    });

    if (!upload) {
      throw new NotFoundException({
        code: "UPLOAD_NOT_FOUND",
        message: "Upload record not found.",
      });
    }

    if (upload.sessionId !== session.id) {
      throw new ForbiddenException({
        code: "UPLOAD_FORBIDDEN",
        message: "You do not have access to this upload.",
      });
    }

    if (upload.expiresAt.getTime() <= Date.now()) {
      await this.prisma.documentUpload.update({
        where: { id: upload.id },
        data: { status: UploadStatus.EXPIRED },
      });
      throw new ConflictException({
        code: "UPLOAD_EXPIRED",
        message: "Upload has expired. Please upload your PDF again.",
      });
    }

    if (upload.status === UploadStatus.VALIDATED) {
      return this.toPublicUploadResponse(upload);
    }

    if (
      upload.status === UploadStatus.REJECTED ||
      upload.status === UploadStatus.EXPIRED ||
      upload.status === UploadStatus.DELETED
    ) {
      throw new ConflictException({
        code: "UPLOAD_INVALID_STATE",
        message: `Upload cannot be finalized in state ${upload.status}.`,
      });
    }

    const meta = await this.storage.objectExists(upload.storageKey);
    if (!meta.exists) {
      throw new BadRequestException({
        code: "UPLOAD_OBJECT_MISSING",
        message:
          "PDF bytes were not uploaded to the signed URL before finalization.",
      });
    }

    const maxBytes = this.getMaxPdfBytes();
    if (meta.sizeBytes !== undefined && meta.sizeBytes > maxBytes) {
      await this.markRejectedAndCleanup(
        upload.id,
        upload.storageKey,
        "Uploaded file exceeds maximum allowed size."
      );
      throw new PayloadTooLargeException({
        code: "FILE_TOO_LARGE",
        message: "Uploaded file exceeds maximum allowed size.",
      });
    }

    await this.prisma.documentUpload.update({
      where: { id: upload.id },
      data: { status: UploadStatus.VALIDATING },
    });

    const bytes = await this.storage.readObjectBytes(upload.storageKey);
    if (bytes.length > maxBytes) {
      await this.markRejectedAndCleanup(
        upload.id,
        upload.storageKey,
        "Uploaded file exceeds maximum allowed size."
      );
      throw new PayloadTooLargeException({
        code: "FILE_TOO_LARGE",
        message: "Uploaded file exceeds maximum allowed size.",
      });
    }

    try {
      const { pageCount } = await this.pdfParser.extractPageCount(bytes);
      const updated = await this.prisma.documentUpload.update({
        where: { id: upload.id },
        data: {
          status: UploadStatus.VALIDATED,
          pageCount,
          originalSizeBytes: bytes.length,
          rejectionReason: null,
        },
      });

      return this.toPublicUploadResponse(updated);
    } catch (error: unknown) {
      const reason =
        error instanceof HttpException
          ? error.message
          : "PDF validation failed.";
      await this.markRejectedAndCleanup(upload.id, upload.storageKey, reason);
      throw error;
    }
  }

  async getUploadForSession(
    session: AuthenticatedCustomerSession,
    uploadId: string
  ) {
    const upload = await this.prisma.documentUpload.findUnique({
      where: { id: uploadId },
    });

    if (!upload) {
      throw new NotFoundException({
        code: "UPLOAD_NOT_FOUND",
        message: "Upload record not found.",
      });
    }

    if (upload.sessionId !== session.id) {
      throw new ForbiddenException({
        code: "UPLOAD_FORBIDDEN",
        message: "You do not have access to this upload.",
      });
    }

    if (
      upload.status !== UploadStatus.EXPIRED &&
      upload.status !== UploadStatus.DELETED &&
      upload.expiresAt.getTime() <= Date.now()
    ) {
      const expired = await this.prisma.documentUpload.update({
        where: { id: upload.id },
        data: { status: UploadStatus.EXPIRED },
      });
      return this.toPublicUploadResponse(expired);
    }

    return this.toPublicUploadResponse(upload);
  }

  private async markRejectedAndCleanup(
    uploadId: string,
    storageKey: string,
    reason: string
  ) {
    await this.prisma.documentUpload.update({
      where: { id: uploadId },
      data: {
        status: UploadStatus.REJECTED,
        rejectionReason: reason.slice(0, 250),
      },
    });
    await this.storage.deleteObject(storageKey).catch(() => undefined);
  }

  private toPublicUploadResponse(upload: {
    id: string;
    shopId: string;
    originalFilename: string;
    mimeType: string;
    originalSizeBytes: number;
    pageCount: number | null;
    status: UploadStatus;
    rejectionReason: string | null;
    expiresAt: Date;
  }) {
    return {
      uploadId: upload.id,
      shopId: upload.shopId,
      fileName: upload.originalFilename,
      mimeType: upload.mimeType,
      sizeBytes: upload.originalSizeBytes,
      pageCount: upload.pageCount,
      status: upload.status,
      rejectionReason: upload.rejectionReason,
      expiresAt: upload.expiresAt.toISOString(),
    };
  }
}
