import { Module } from "@nestjs/common";
import { ShopsModule } from "@/modules/shops/shops.module";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { ShopkeeperOrdersController } from "./shopkeeper-orders.controller";
import { ShopkeeperOrdersService } from "./shopkeeper-orders.service";

@Module({
  imports: [ShopsModule],
  controllers: [OrdersController, ShopkeeperOrdersController],
  providers: [OrdersService, ShopkeeperOrdersService],
  exports: [OrdersService, ShopkeeperOrdersService],
})
export class OrdersModule {}
