import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DevStubPaymentProvider } from "./dev-stub-payment.provider";
import { HmacWebhookPaymentProvider } from "./hmac-webhook-payment.provider";
import { PAYMENT_PROVIDER } from "./payment-provider.interface";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

@Module({
  controllers: [PaymentsController],
  providers: [
    DevStubPaymentProvider,
    HmacWebhookPaymentProvider,
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService, DevStubPaymentProvider, HmacWebhookPaymentProvider],
      useFactory: (
        configService: ConfigService,
        devStub: DevStubPaymentProvider,
        hmacProvider: HmacWebhookPaymentProvider
      ) => {
        const provider = configService.get<string>("paymentProvider");
        return provider === "hmac_provider" ? hmacProvider : devStub;
      },
    },
    PaymentsService,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
