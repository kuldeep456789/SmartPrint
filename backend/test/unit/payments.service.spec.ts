import {
  ConflictException,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { sha256Hex, signHmacSha256 } from "../../src/common/utils/crypto.util";
import type { PrismaService } from "../../src/database/prisma.service";
import { DevStubPaymentProvider } from "../../src/modules/payments/dev-stub-payment.provider";
import { PaymentsService } from "../../src/modules/payments/payments.service";

describe("PaymentsService", () => {
  const webhookSecret = "test-webhook-secret-minimum-32-characters";

  function makeHarness() {
    const orderToken = "order-secret-token";
    const order = {
      id: "ord_1",
      orderCode: "SPT10001",
      paymentMethod: PaymentMethod.ONLINE as PaymentMethod,
      status: OrderStatus.AWAITING_PAYMENT,
      amountPaise: 4000,
      currency: "INR",
      accessTokenHash: sha256Hex(orderToken),
      payments: [
        {
          id: "pay_1",
          orderId: "ord_1",
          provider: "DEV_STUB",
          providerReference: "dev_pay_ref1",
          amountPaise: 4000,
          currency: "INR",
          status: PaymentStatus.PENDING,
        },
      ],
    };

    const webhookEvents = new Set<string>();
    const statusEvents: Array<{ status: OrderStatus; note: string }> = [];

    const prisma = {
      printOrder: {
        findUnique: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockImplementation(async ({ data }) => {
          order.status = data.status;
          return order;
        }),
      },
      payment: {
        findUnique: jest.fn().mockImplementation(async ({ where }) => {
          if (where.providerReference === "dev_pay_ref1") {
            return { ...order.payments[0], order };
          }
          return null;
        }),
        update: jest.fn().mockImplementation(async ({ data }) => {
          order.payments[0].status = data.status;
          return order.payments[0];
        }),
      },
      webhookEventLog: {
        findUnique: jest.fn().mockImplementation(async ({ where }) => {
          const key = `${where.provider_eventId.provider}:${where.provider_eventId.eventId}`;
          return webhookEvents.has(key)
            ? { id: "evt_log", orderId: order.id }
            : null;
        }),
        create: jest.fn().mockImplementation(async ({ data }) => {
          webhookEvents.add(`${data.provider}:${data.eventId}`);
          return data;
        }),
      },
      orderStatusEvent: {
        create: jest.fn().mockImplementation(async ({ data }) => {
          statusEvents.push({ status: data.status, note: data.note });
          return data;
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma)
      ),
    } as unknown as PrismaService;

    const config = {
      get: jest.fn((key: string) =>
        key === "paymentWebhookSecret" ? webhookSecret : undefined
      ),
    } as unknown as ConfigService;

    const provider = new DevStubPaymentProvider(config);
    const service = new PaymentsService(prisma, provider);

    return { service, order, orderToken, statusEvents };
  }

  it("rejects webhook requests with invalid HMAC signature", async () => {
    const { service } = makeHarness();
    const body = {
      eventId: "evt_1",
      providerReference: "dev_pay_ref1",
      amountPaise: 4000,
      currency: "INR",
      outcome: "SUCCEEDED",
    };

    await expect(
      service.handleWebhook({
        rawBody: Buffer.from(JSON.stringify(body)),
        signature: "0000deadbeef",
        parsedBody: body,
      })
    ).rejects.toThrow(UnauthorizedException);
  });

  it("rejects webhook with tampered amountPaise", async () => {
    const { service } = makeHarness();
    const body = {
      eventId: "evt_tampered",
      providerReference: "dev_pay_ref1",
      amountPaise: 100,
      currency: "INR",
      outcome: "SUCCEEDED",
    };
    const rawBody = Buffer.from(JSON.stringify(body));
    const sig = signHmacSha256(rawBody, webhookSecret);

    await expect(
      service.handleWebhook({
        rawBody,
        signature: sig,
        parsedBody: body,
      })
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it("processes valid webhook once and handles duplicate webhook idempotently", async () => {
    const { service, order, statusEvents } = makeHarness();
    const body = {
      eventId: "evt_valid_1",
      providerReference: "dev_pay_ref1",
      orderId: "ord_1",
      amountPaise: 4000,
      currency: "INR",
      outcome: "SUCCEEDED",
    };
    const rawBody = Buffer.from(JSON.stringify(body));
    const sig = signHmacSha256(rawBody, webhookSecret);

    const first = await service.handleWebhook({
      rawBody,
      signature: sig,
      parsedBody: body,
    });
    expect(first.duplicate).toBe(false);
    expect(order.status).toBe(OrderStatus.PAID);
    expect(statusEvents).toHaveLength(1);

    const second = await service.handleWebhook({
      rawBody,
      signature: sig,
      parsedBody: body,
    });
    expect(second.duplicate).toBe(true);
    expect(statusEvents).toHaveLength(1);
  });

  it("blocks online payment intent creation for counter orders", async () => {
    const { service, order, orderToken } = makeHarness();
    order.paymentMethod = PaymentMethod.COUNTER;

    await expect(
      service.createPaymentIntent(order.id, orderToken)
    ).rejects.toThrow(ConflictException);
  });
});
