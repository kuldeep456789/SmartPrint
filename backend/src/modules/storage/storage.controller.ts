import {
  BadRequestException,
  Controller,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request } from "express";
import { LocalPrivateStorageAdapter } from "./local-private-storage.adapter";

@ApiExcludeController()
@Controller("storage/local")
export class StorageController {
  constructor(private readonly localAdapter: LocalPrivateStorageAdapter) {}

  @Put("upload")
  async uploadWithSignedUrl(
    @Query("token") token: string,
    @Req() req: Request & { rawBody?: Buffer }
  ) {
    if (!token) {
      throw new BadRequestException({
        code: "MISSING_TOKEN",
        message: "Signed upload token is required.",
      });
    }

    let bodyBuffer: Buffer;
    if (Buffer.isBuffer(req.body)) {
      bodyBuffer = req.body;
    } else if (Buffer.isBuffer(req.rawBody)) {
      bodyBuffer = req.rawBody;
    } else {
      bodyBuffer = await new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        req.on("end", () => resolve(Buffer.concat(chunks)));
        req.on("error", reject);
      });
    }

    const sizeBytes = await this.localAdapter.writeUploadedObject(
      token,
      bodyBuffer
    );

    return { uploaded: true, sizeBytes };
  }
}
