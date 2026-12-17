export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");

export interface CreateProviderIntentInput {
  orderId: string;
  orderCode: string;
  amountPaise: number;
  currency: string;
  idempotencyKey?: string;
}

export interface CreateProviderIntentOutput {
  providerReference: string;
  checkoutMode: string;
  isDevelopmentStub: boolean;
  clientPayload: Record<string, unknown>;
}

export interface VerifiedWebhookEvent {
  valid: boolean;
  eventId: string;
  providerReference: string;
  orderId?: string;
  amountPaise: number;
  currency: string;
  outcome: "SUCCEEDED" | "FAILED";
}

export interface PaymentProviderAdapter {
  readonly providerName: string;
  readonly isDevelopmentStub: boolean;

  createPaymentIntent(
    input: CreateProviderIntentInput
  ): Promise<CreateProviderIntentOutput>;

  verifyWebhook(params: {
    rawBody: Buffer;
    signature: string;
    parsedBody: unknown;
  }): Promise<VerifiedWebhookEvent>;
}
