import { Module } from "@nestjs/common";
import { ShopsModule } from "@/modules/shops/shops.module";
import { StorageModule } from "@/modules/storage/storage.module";
import { PdfParserService } from "./pdf-parser.service";
import { UploadsController } from "./uploads.controller";
import { UploadsService } from "./uploads.service";

@Module({
  imports: [StorageModule, ShopsModule],
  controllers: [UploadsController],
  providers: [UploadsService, PdfParserService],
  exports: [UploadsService, PdfParserService],
})
export class UploadsModule {}
