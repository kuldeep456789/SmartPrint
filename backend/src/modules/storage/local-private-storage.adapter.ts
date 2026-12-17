import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { signHmacSha256, verifyHmacSha256 } from "@/common/utils/crypto.util";
import type {
  SignedDownloadResult,
  SignedUploadResult,
  StorageAdapter,
  StorageObjectMetadata,
} from "./storage.interface";

interface LocalSignedPayload {
  op: "PUT" | "GET";
  storageKey: string;
  maxBytes?: number;
  exp: number;
}

@Injectable()
export class LocalPrivateStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;
  private readonly signingSecret: string;
  private readonly apiBaseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.rootDir = path.resolve(
      process.cwd(),
      this.configService.get<string>("storageLocalDir") ?? "./.private-storage"
    );
    this.signingSecret =
      this.configService.get<string>("storageSigningSecret") ?? "";
    this.apiBaseUrl = (
      this.configService.get<string>("apiPublicBaseUrl") ??
      "http://localhost:4000"
    ).replace(/\/$/, "");
  }

  private resolveSafePath(storageKey: string): string {
    const normalizedKey = storageKey.replace(/^\/+/, "");
    const target = path.resolve(this.rootDir, normalizedKey);
    if (!target.startsWith(this.rootDir + path.sep)) {
      throw new BadRequestException({
        code: "INVALID_STORAGE_KEY",
        message: "Invalid storage key.",
      });
    }
    return target;
  }

  private createToken(payload: LocalSignedPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64url"
    );
    const sig = signHmacSha256(encoded, this.signingSecret);
    return `${encoded}.${sig}`;
  }

  verifyAndDecodeToken(
    token: string,
    expectedOp: "PUT" | "GET"
  ): LocalSignedPayload {
    const parts = token.split(".");
    if (parts.length !== 2) {
      throw new ForbiddenException({
        code: "INVALID_UPLOAD_TOKEN",
        message: "Malformed signed storage token.",
      });
    }

    const [encoded, sig] = parts;
    if (!verifyHmacSha256(encoded, sig, this.signingSecret)) {
      throw new ForbiddenException({
        code: "INVALID_UPLOAD_SIGNATURE",
        message: "Invalid signed storage token signature.",
      });
    }

    let payload: LocalSignedPayload;
    try {
      payload = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8")
      ) as LocalSignedPayload;
    } catch {
      throw new ForbiddenException({
        code: "INVALID_UPLOAD_TOKEN",
        message: "Unreadable signed storage token.",
      });
    }

    if (payload.op !== expectedOp) {
      throw new ForbiddenException({
        code: "INVALID_TOKEN_OPERATION",
        message: "Signed token operation mismatch.",
      });
    }

    if (payload.exp <= Date.now()) {
      throw new ForbiddenException({
        code: "SIGNED_URL_EXPIRED",
        message: "Signed storage URL has expired.",
      });
    }

    return payload;
  }

  async createSignedUploadUrl(params: {
    storageKey: string;
    contentType: string;
    maxBytes: number;
    ttlSeconds: number;
  }): Promise<SignedUploadResult> {
    const expiresAt = new Date(Date.now() + params.ttlSeconds * 1000);
    const token = this.createToken({
      op: "PUT",
      storageKey: params.storageKey,
      maxBytes: params.maxBytes,
      exp: expiresAt.getTime(),
    });

    return {
      url: `${this.apiBaseUrl}/api/v1/storage/local/upload?token=${encodeURIComponent(token)}`,
      method: "PUT",
      expiresAt,
    };
  }

  async createSignedDownloadUrl(params: {
    storageKey: string;
    ttlSeconds: number;
  }): Promise<SignedDownloadResult> {
    const expiresAt = new Date(Date.now() + params.ttlSeconds * 1000);
    const token = this.createToken({
      op: "GET",
      storageKey: params.storageKey,
      exp: expiresAt.getTime(),
    });

    return {
      url: `${this.apiBaseUrl}/api/v1/storage/local/object?token=${encodeURIComponent(token)}`,
      expiresAt,
    };
  }

  async writeUploadedObject(token: string, bytes: Buffer): Promise<number> {
    const payload = this.verifyAndDecodeToken(token, "PUT");
    if (payload.maxBytes && bytes.length > payload.maxBytes) {
      throw new PayloadTooLargeException({
        code: "FILE_TOO_LARGE",
        message: `Uploaded file exceeds maximum allowed size (${payload.maxBytes} bytes).`,
      });
    }
    if (bytes.length === 0) {
      throw new BadRequestException({
        code: "EMPTY_UPLOAD",
        message: "Uploaded file body is empty.",
      });
    }

    const filePath = this.resolveSafePath(payload.storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, bytes);
    return bytes.length;
  }

  async objectExists(storageKey: string): Promise<StorageObjectMetadata> {
    const filePath = this.resolveSafePath(storageKey);
    try {
      const info = await stat(filePath);
      return { exists: info.isFile(), sizeBytes: info.size };
    } catch {
      return { exists: false };
    }
  }

  async readObjectBytes(storageKey: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(storageKey);
    try {
      return await readFile(filePath);
    } catch {
      throw new NotFoundException({
        code: "OBJECT_NOT_FOUND",
        message: "Stored document object was not found.",
      });
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const filePath = this.resolveSafePath(storageKey);
    await rm(filePath, { force: true });
  }
}
