import { Module } from "@nestjs/common";
import { ShopkeeperShopController } from "./shopkeeper-shop.controller";
import { ShopkeeperShopService } from "./shopkeeper-shop.service";
import { ShopsController } from "./shops.controller";
import { ShopsService } from "./shops.service";

@Module({
  controllers: [ShopsController, ShopkeeperShopController],
  providers: [ShopsService, ShopkeeperShopService],
  exports: [ShopsService, ShopkeeperShopService],
})
export class ShopsModule {}
