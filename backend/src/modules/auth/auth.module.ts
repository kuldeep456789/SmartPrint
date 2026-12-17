import { Global, Module } from "@nestjs/common";
import { ShopkeeperAuthController } from "./shopkeeper-auth.controller";
import { ShopkeeperAuthGuard } from "./shopkeeper-auth.guard";
import { ShopkeeperAuthService } from "./shopkeeper-auth.service";

@Global()
@Module({
  controllers: [ShopkeeperAuthController],
  providers: [ShopkeeperAuthService, ShopkeeperAuthGuard],
  exports: [ShopkeeperAuthService, ShopkeeperAuthGuard],
})
export class AuthModule {}
