import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { verifyHmacSha256 } from "@/common/utils/crypto.util";
import type {
  CreateProviderIntentInput,
  CreateProviderIntentOutput,
  PaymentProviderAdapter,
  VerifiedWebhookEvent,
} from "./payment-provider.interface";

@Injectable()
export class DevStubPaymentProvider implements PaymentProviderAdapter {
  readonly providerName = "DEV_STUB";
  readonly isDevelopmentStub = true;

  constructor(private readonly configService: ConfigService) {}

  async createPaymentIntent(
    input: CreateProviderIntentInput
  ): Promise<CreateProviderIntentOutput> {
    const providerReference = `dev_pay_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

    return {
      providerReference,
      checkoutMode: "DEV_STUB",
      isDevelopmentStub: true,
      clientPayload: {
        warning:
          "Development payment stub active. Order remains AWAITING_PAYMENT until a signed webhook verifies payment.",
        providerReference,
        amountPaise: input.amountPaise,
        currency: input.currency,
        orderCode: input.orderCode,
      },
    };
  }

  async verifyWebhook(params: {
    rawBody: Buffer;
    signature: string;
    parsedBody: unknown;
  }): Promise<VerifiedWebhookEvent> {
    const secret =
      this.configService.get<string>("paymentWebhookSecret") ?? "";
    const valid = verifyHmacSha256(params.rawBody, params.signature, secret);
    const body = (params.parsedBody ?? {}) as Record<string, unknown>;

    return {
      valid,
      eventId: String(body.eventId ?? ""),
      providerReference: String(body.providerReference ?? ""),
      orderId: typeof body.orderId === "string" ? body.orderId : undefined,
      amountPaise: Number(body.amountPaise ?? 0),
      currency: String(body.currency ?? "INR"),
      outcome: body.outcome === "FAILED" ? "FAILED" : "SUCCEEDED",
    };
  }
}
