import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { OrderStatus } from "@prisma/client";
import {
  CurrentShopkeeper,
  type AuthenticatedShopkeeper,
} from "@/modules/auth/current-shopkeeper.decorator";
import { CancelShopOrderDto } from "./dto/order-action.dto";
import { ShopkeeperAuthGuard } from "@/modules/auth/shopkeeper-auth.guard";
import { ShopkeeperOrdersService } from "./shopkeeper-orders.service";

@ApiTags("shopkeeper-orders")
@ApiBearerAuth()
@UseGuards(ShopkeeperAuthGuard)
@Controller("shopkeeper/orders")
export class ShopkeeperOrdersController {
  constructor(private readonly ordersService: ShopkeeperOrdersService) {}

  @Get()
  @ApiOperation({ summary: "List print orders belonging to the authenticated shopkeeper's shop" })
  @ApiQuery({ name: "status", enum: OrderStatus, required: false })
  async listOrders(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Query("status") status?: OrderStatus
  ) {
    return this.ordersService.listOrders(user.userId, status);
  }

  @Get(":orderId")
  @ApiOperation({ summary: "Get shop-scoped order detail" })
  async getOrderDetail(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Param("orderId") orderId: string
  ) {
    return this.ordersService.getOrderDetail(user.userId, orderId);
  }

  @Post(":orderId/acknowledge")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Acknowledge a paid online order or authorize a pay-at-counter order",
  })
  async acknowledgeOrder(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Param("orderId") orderId: string
  ) {
    return this.ordersService.acknowledgeOrder(user.userId, orderId);
  }

  @Post(":orderId/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel an eligible order belonging to the shop" })
  async cancelOrder(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Param("orderId") orderId: string,
    @Body() dto: CancelShopOrderDto
  ) {
    return this.ordersService.cancelOrder(user.userId, orderId, dto);
  }
}
