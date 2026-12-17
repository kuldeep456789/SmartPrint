import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { OrderAccessGuard } from "@/common/guards/order-access.guard";
import { CreatePaymentIntentDto } from "./dto/create-payment.dto";
import { PaymentsService } from "./payments.service";

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("create")
  @UseGuards(OrderAccessGuard)
  @ApiBearerAuth()
  @ApiHeader({ name: "idempotency-key", required: false })
  @ApiOperation({
    summary: "Create provider payment intent for an online print order",
  })
  async createIntent(
    @Body() dto: CreatePaymentIntentDto,
    @Req() req: Request & { orderAccessToken?: string },
    @Headers("idempotency-key") idempotencyKey?: string
  ) {
    return this.paymentsService.createPaymentIntent(
      dto.orderId,
      req.orderAccessToken!,
      idempotencyKey?.trim()
    );
  }

  @Post("webhook")
  @ApiHeader({
    name: "x-webhook-signature",
    required: true,
    description: "HMAC-SHA256 hex signature computed over the raw request body",
  })
  @ApiOperation({
    summary:
      "Receive and cryptographically verify provider payment webhook idempotently",
  })
  async receiveWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers("x-webhook-signature") signature: string,
    @Body() parsedBody: unknown
  ) {
    const rawBody =
      req.rawBody ?? Buffer.from(JSON.stringify(parsedBody ?? {}), "utf8");
    return this.paymentsService.handleWebhook({
      rawBody,
      signature: signature ?? "",
      parsedBody,
    });
  }
}
