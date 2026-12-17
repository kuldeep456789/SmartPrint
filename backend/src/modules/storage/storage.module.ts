import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { LocalPrivateStorageAdapter } from "./local-private-storage.adapter";
import { S3StorageAdapter } from "./s3-storage.adapter";
import { StorageController } from "./storage.controller";
import { STORAGE_ADAPTER } from "./storage.interface";

@Module({
  controllers: [StorageController],
  providers: [
    LocalPrivateStorageAdapter,
    S3StorageAdapter,
    {
      provide: STORAGE_ADAPTER,
      inject: [ConfigService, LocalPrivateStorageAdapter, S3StorageAdapter],
      useFactory: (
        configService: ConfigService,
        localAdapter: LocalPrivateStorageAdapter,
        s3Adapter: S3StorageAdapter
      ) => {
        const driver = configService.get<string>("storageDriver");
        return driver === "s3" ? s3Adapter : localAdapter;
      },
    },
  ],
  exports: [STORAGE_ADAPTER, LocalPrivateStorageAdapter],
})
export class StorageModule {}
