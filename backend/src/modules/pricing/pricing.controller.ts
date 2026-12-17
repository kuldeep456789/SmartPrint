import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentSession,
  type AuthenticatedCustomerSession,
} from "@/common/decorators/current-session.decorator";
import { CustomerSessionGuard } from "@/common/guards/customer-session.guard";
import { CreateQuoteDto } from "./dto/create-quote.dto";
import { PricingService } from "./pricing.service";

@ApiTags("print-orders")
@ApiHeader({
  name: "x-customer-session",
  description: "Short-lived anonymous customer session token",
  required: true,
})
@UseGuards(CustomerSessionGuard)
@Controller("print-orders")
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post("quote")
  @ApiOperation({
    summary: "Calculate and persist an expiring server-side quote in integer paise",
  })
  async createQuote(
    @CurrentSession() session: AuthenticatedCustomerSession,
    @Body() dto: CreateQuoteDto
  ) {
    return this.pricingService.createQuote(session, dto);
  }
}
