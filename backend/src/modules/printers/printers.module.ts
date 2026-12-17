import { Module } from "@nestjs/common";
import { ShopsModule } from "@/modules/shops/shops.module";
import { PrintersController } from "./printers.controller";
import { PrintersService } from "./printers.service";

@Module({
  imports: [ShopsModule],
  controllers: [PrintersController],
  providers: [PrintersService],
  exports: [PrintersService],
})
export class PrintersModule {}
