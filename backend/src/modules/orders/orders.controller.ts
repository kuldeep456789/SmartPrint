import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import {
  CurrentSession,
  type AuthenticatedCustomerSession,
} from "@/common/decorators/current-session.decorator";
import { CustomerSessionGuard } from "@/common/guards/customer-session.guard";
import { OrderAccessGuard } from "@/common/guards/order-access.guard";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrdersService } from "./orders.service";

@ApiTags("print-orders")
@Controller("print-orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @UseGuards(CustomerSessionGuard)
  @ApiHeader({ name: "x-customer-session", required: true })
  @ApiHeader({
    name: "idempotency-key",
    required: false,
    description: "Optional idempotency key to safely retry order creation",
  })
  @ApiOperation({
    summary:
      "Create print order and initial payment record transactionally from valid upload and quote",
  })
  async createOrder(
    @CurrentSession() session: AuthenticatedCustomerSession,
    @Body() dto: CreateOrderDto,
    @Headers("idempotency-key") idempotencyKey?: string
  ) {
    return this.ordersService.createOrder(session, dto, idempotencyKey?.trim());
  }

  @Get(":id")
  @UseGuards(OrderAccessGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Retrieve print order status and timeline using order access token",
  })
  async getOrder(
    @Param("id") orderId: string,
    @Req() req: Request & { orderAccessToken?: string }
  ) {
    return this.ordersService.getOrderForCustomer(
      orderId,
      req.orderAccessToken!
    );
  }
}
