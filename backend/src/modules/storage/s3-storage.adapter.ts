import { Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
  SignedDownloadResult,
  SignedUploadResult,
  StorageAdapter,
  StorageObjectMetadata,
} from "./storage.interface";

@Injectable()
export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly configService: ConfigService) {
    const s3Cfg = this.configService.get<{
      bucket: string;
      region: string;
      endpoint?: string;
      accessKeyId?: string;
      secretAccessKey?: string;
      forcePathStyle: boolean;
    }>("s3")!;

    this.bucket = s3Cfg.bucket;
    this.client = new S3Client({
      region: s3Cfg.region,
      endpoint: s3Cfg.endpoint,
      forcePathStyle: s3Cfg.forcePathStyle,
      credentials:
        s3Cfg.accessKeyId && s3Cfg.secretAccessKey
          ? {
              accessKeyId: s3Cfg.accessKeyId,
              secretAccessKey: s3Cfg.secretAccessKey,
            }
          : undefined,
    });
  }

  async createSignedUploadUrl(params: {
    storageKey: string;
    contentType: string;
    maxBytes: number;
    ttlSeconds: number;
  }): Promise<SignedUploadResult> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.storageKey,
      ContentType: params.contentType,
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: params.ttlSeconds,
    });
    return {
      url,
      method: "PUT",
      expiresAt: new Date(Date.now() + params.ttlSeconds * 1000),
    };
  }

  async createSignedDownloadUrl(params: {
    storageKey: string;
    ttlSeconds: number;
  }): Promise<SignedDownloadResult> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.storageKey,
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: params.ttlSeconds,
    });
    return {
      url,
      expiresAt: new Date(Date.now() + params.ttlSeconds * 1000),
    };
  }

  async objectExists(storageKey: string): Promise<StorageObjectMetadata> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        })
      );
      return {
        exists: true,
        sizeBytes: head.ContentLength,
      };
    } catch {
      return { exists: false };
    }
  }

  async readObjectBytes(storageKey: string): Promise<Buffer> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        })
      );
      if (!response.Body) {
        throw new NotFoundException("Empty S3 object body.");
      }
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch {
      throw new NotFoundException({
        code: "OBJECT_NOT_FOUND",
        message: "Stored PDF object was not found in S3.",
      });
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
  }
}
