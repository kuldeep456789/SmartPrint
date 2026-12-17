import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentShopkeeper,
  type AuthenticatedShopkeeper,
} from "@/modules/auth/current-shopkeeper.decorator";
import { ShopkeeperAuthGuard } from "@/modules/auth/shopkeeper-auth.guard";
import { UpsertPrinterDto } from "./dto/printer.dto";
import { PrintersService } from "./printers.service";

@ApiTags("shopkeeper-printers")
@ApiBearerAuth()
@UseGuards(ShopkeeperAuthGuard)
@Controller("shopkeeper/shops/current/printer")
export class PrintersController {
  constructor(private readonly printersService: PrintersService) {}

  @Get()
  @ApiOperation({ summary: "Get the shop's single configured printer" })
  async getCurrentPrinter(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.printersService.getCurrentPrinter(user.userId);
  }

  @Put()
  @ApiOperation({
    summary: "Configure the shop's single printer (max 1 printer per shop in V1)",
  })
  async upsertCurrentPrinter(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Body() dto: UpsertPrinterDto
  ) {
    return this.printersService.upsertCurrentPrinter(user.userId, dto);
  }
}
