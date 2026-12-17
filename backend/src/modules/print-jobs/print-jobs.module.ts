import { Global, Module } from "@nestjs/common";
import { StorageModule } from "@/modules/storage/storage.module";
import { PrintJobsService } from "./print-jobs.service";

@Global()
@Module({
  imports: [StorageModule],
  providers: [PrintJobsService],
  exports: [PrintJobsService],
})
export class PrintJobsModule {}
