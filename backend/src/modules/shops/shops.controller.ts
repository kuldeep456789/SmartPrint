import { Controller, Get, Param } from "@nestjs/common";
import { ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import { ShopsService } from "./shops.service";

@ApiTags("public-shops")
@Controller("public/shops")
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get(":slug")
  @ApiOperation({ summary: "Fetch public shop profile and active status" })
  @ApiParam({ name: "slug", example: "rahul-xerox" })
  async getPublicShop(@Param("slug") slug: string) {
    return this.shopsService.getPublicShopBySlug(slug);
  }

  @Get(":slug/pricing")
  @ApiOperation({
    summary: "Fetch shop per-page rates (in integer paise) and supported options",
  })
  @ApiParam({ name: "slug", example: "rahul-xerox" })
  async getShopPricing(@Param("slug") slug: string) {
    return this.shopsService.getShopPricingBySlug(slug);
  }
}
