import { Module } from "@nestjs/common";
import { PrintJobsModule } from "@/modules/print-jobs/print-jobs.module";
import { ShopsModule } from "@/modules/shops/shops.module";
import { PrintAgentAuthGuard } from "./print-agent-auth.guard";
import { PrintAgentsController } from "./print-agents.controller";
import { PrintAgentsService } from "./print-agents.service";
import { ShopkeeperAgentsController } from "./shopkeeper-agents.controller";

@Module({
  imports: [ShopsModule, PrintJobsModule],
  controllers: [PrintAgentsController, ShopkeeperAgentsController],
  providers: [PrintAgentsService, PrintAgentAuthGuard],
  exports: [PrintAgentsService],
})
export class PrintAgentsModule {}
