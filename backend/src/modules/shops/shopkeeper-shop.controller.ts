import { Body, Controller, Get, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentShopkeeper,
  type AuthenticatedShopkeeper,
} from "@/modules/auth/current-shopkeeper.decorator";
import { ShopkeeperAuthGuard } from "@/modules/auth/shopkeeper-auth.guard";
import {
  CreateShopkeeperShopDto,
  UpdateShopkeeperShopDto,
  UpdateShopPricingDto,
  UpdateShopStatusDto,
} from "./dto/shop.dto";
import { ShopkeeperShopService } from "./shopkeeper-shop.service";

@ApiTags("shopkeeper-shop")
@ApiBearerAuth()
@UseGuards(ShopkeeperAuthGuard)
@Controller("shopkeeper/shops")
export class ShopkeeperShopController {
  constructor(private readonly shopService: ShopkeeperShopService) {}

  @Post()
  @ApiOperation({ summary: "Onboard and create the authenticated owner's shop" })
  async createShop(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Body() dto: CreateShopkeeperShopDto
  ) {
    return this.shopService.createShop(user.userId, dto);
  }

  @Get("current")
  @ApiOperation({ summary: "Get the authenticated owner's current shop profile" })
  async getCurrentShop(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.shopService.getCurrentShop(user.userId);
  }

  @Patch("current")
  @ApiOperation({ summary: "Update the authenticated owner's shop profile" })
  async updateCurrentShop(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Body() dto: UpdateShopkeeperShopDto
  ) {
    return this.shopService.updateCurrentShop(user.userId, dto);
  }

  @Patch("current/status")
  @ApiOperation({ summary: "Set shop availability status (ACTIVE/INACTIVE/BUSY)" })
  async updateCurrentStatus(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Body() dto: UpdateShopStatusDto
  ) {
    return this.shopService.updateCurrentShopStatus(user.userId, dto);
  }

  @Get("current/pricing")
  @ApiOperation({ summary: "Get current versioned shop pricing and limits" })
  async getCurrentPricing(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.shopService.getCurrentPricing(user.userId);
  }

  @Put("current/pricing")
  @ApiOperation({
    summary: "Update shop rates in integer paise (creates a new pricing version)",
  })
  async updateCurrentPricing(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Body() dto: UpdateShopPricingDto
  ) {
    return this.shopService.updateCurrentPricing(user.userId, dto);
  }

  @Get("current/qr")
  @ApiOperation({
    summary: "Generate permanent QR code for the public customer shop URL",
  })
  async getCurrentQr(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.shopService.getCurrentQr(user.userId);
  }
}
