import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { safeEqualStrings, sha256Hex } from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import { PrintJobsService } from "@/modules/print-jobs/print-jobs.service";
import {
  PAYMENT_PROVIDER,
  type PaymentProviderAdapter,
} from "./payment-provider.interface";

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProviderAdapter,
    @Optional() private readonly printJobsService?: PrintJobsService
  ) {}

  async createPaymentIntent(
    orderId: string,
    accessToken: string,
    idempotencyKey?: string
  ) {
    const order = await this.prisma.printOrder.findUnique({
      where: { id: orderId },
      include: {
        payments: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: "ORDER_NOT_FOUND",
        message: "Order not found.",
      });
    }

    if (!safeEqualStrings(sha256Hex(accessToken), order.accessTokenHash)) {
      throw new ForbiddenException({
        code: "ORDER_ACCESS_DENIED",
        message: "Invalid order access credential.",
      });
    }

    if (order.paymentMethod !== PaymentMethod.ONLINE) {
      throw new ConflictException({
        code: "COUNTER_PAYMENT_ORDER",
        message:
          "Pay-at-counter orders cannot create an online payment intent.",
      });
    }

    if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      throw new ConflictException({
        code: "ORDER_NOT_PAYABLE",
        message: `Order is in state ${order.status} and cannot initiate payment.`,
      });
    }

    if (idempotencyKey) {
      const existingByKey = await this.prisma.payment.findUnique({
        where: { idempotencyKey },
      });
      if (existingByKey) {
        if (existingByKey.orderId !== order.id) {
          throw new ConflictException({
            code: "IDEMPOTENCY_KEY_MISMATCH",
            message: "Idempotency-Key already used for a different order.",
          });
        }
        return {
          paymentId: existingByKey.id,
          orderId: order.id,
          provider: existingByKey.provider,
          providerReference: existingByKey.providerReference,
          amountPaise: existingByKey.amountPaise,
          currency: existingByKey.currency,
          status: existingByKey.status,
          isDevelopmentStub: this.provider.isDevelopmentStub,
          idempotentReplay: true,
        };
      }
    }

    const existingPending = order.payments.find(
      (p) => p.status === PaymentStatus.PENDING && p.providerReference
    );
    if (existingPending) {
      return {
        paymentId: existingPending.id,
        orderId: order.id,
        provider: existingPending.provider,
        providerReference: existingPending.providerReference,
        amountPaise: existingPending.amountPaise,
        currency: existingPending.currency,
        status: existingPending.status,
        isDevelopmentStub: this.provider.isDevelopmentStub,
        idempotentReplay: true,
      };
    }

    const intent = await this.provider.createPaymentIntent({
      orderId: order.id,
      orderCode: order.orderCode,
      amountPaise: order.amountPaise,
      currency: order.currency,
      idempotencyKey,
    });

    const initialPayment = order.payments.find(
      (p) => p.status === PaymentStatus.CREATED
    );

    const savedPayment = initialPayment
      ? await this.prisma.payment.update({
          where: { id: initialPayment.id },
          data: {
            provider: this.provider.providerName,
            providerReference: intent.providerReference,
            status: PaymentStatus.PENDING,
            idempotencyKey: idempotencyKey ?? null,
          },
        })
      : await this.prisma.payment.create({
          data: {
            orderId: order.id,
            provider: this.provider.providerName,
            providerReference: intent.providerReference,
            amountPaise: order.amountPaise,
            currency: order.currency,
            status: PaymentStatus.PENDING,
            idempotencyKey: idempotencyKey ?? null,
          },
        });

    return {
      paymentId: savedPayment.id,
      orderId: order.id,
      provider: savedPayment.provider,
      providerReference: savedPayment.providerReference,
      amountPaise: savedPayment.amountPaise,
      currency: savedPayment.currency,
      status: savedPayment.status,
      checkoutMode: intent.checkoutMode,
      isDevelopmentStub: intent.isDevelopmentStub,
      clientPayload: intent.clientPayload,
    };
  }

  async handleWebhook(params: {
    rawBody: Buffer;
    signature: string;
    parsedBody: unknown;
  }) {
    if (!params.signature) {
      throw new UnauthorizedException({
        code: "WEBHOOK_SIGNATURE_MISSING",
        message: "Missing webhook signature header.",
      });
    }

    const event = await this.provider.verifyWebhook(params);
    if (!event.valid) {
      throw new UnauthorizedException({
        code: "WEBHOOK_SIGNATURE_INVALID",
        message: "Invalid payment webhook signature.",
      });
    }

    if (!event.eventId || !event.providerReference) {
      throw new BadRequestException({
        code: "WEBHOOK_MALFORMED",
        message: "Webhook payload missing eventId or providerReference.",
      });
    }

    const existingEvent = await this.prisma.webhookEventLog.findUnique({
      where: {
        provider_eventId: {
          provider: this.provider.providerName,
          eventId: event.eventId,
        },
      },
    });

    if (existingEvent) {
      return {
        received: true,
        duplicate: true,
        orderId: existingEvent.orderId,
      };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { providerReference: event.providerReference },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundException({
        code: "PAYMENT_REFERENCE_NOT_FOUND",
        message: "No payment record matched the webhook providerReference.",
      });
    }

    if (event.orderId && event.orderId !== payment.orderId) {
      throw new UnprocessableEntityException({
        code: "WEBHOOK_ORDER_MISMATCH",
        message: "Webhook orderId does not match stored payment record.",
      });
    }

    if (
      event.amountPaise !== payment.amountPaise ||
      event.currency.toUpperCase() !== payment.currency.toUpperCase()
    ) {
      throw new UnprocessableEntityException({
        code: "WEBHOOK_AMOUNT_MISMATCH",
        message:
          "Webhook amount or currency does not match the authoritative stored payment.",
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.webhookEventLog.create({
        data: {
          provider: this.provider.providerName,
          eventId: event.eventId,
          orderId: payment.orderId,
        },
      });

      if (event.outcome === "SUCCEEDED") {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.SUCCEEDED,
            verifiedAt: new Date(),
          },
        });

        if (payment.order.status !== OrderStatus.PAID) {
          await tx.printOrder.update({
            where: { id: payment.orderId },
            data: { status: OrderStatus.PAID },
          });

          await tx.orderStatusEvent.create({
            data: {
              orderId: payment.orderId,
              status: OrderStatus.PAID,
              note: `Online payment verified via ${this.provider.providerName} webhook (${event.eventId}).`,
            },
          });
        }
      } else {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.FAILED },
        });

        await tx.orderStatusEvent.create({
          data: {
            orderId: payment.orderId,
            status: payment.order.status,
            note: `Payment failed via ${this.provider.providerName} webhook (${event.eventId}).`,
          },
        });
      }

      return {
        received: true,
        duplicate: false,
        orderId: payment.orderId,
        paymentStatus:
          event.outcome === "SUCCEEDED"
            ? PaymentStatus.SUCCEEDED
            : PaymentStatus.FAILED,
      };
    });

    if (event.outcome === "SUCCEEDED") {
      await this.printJobsService
        ?.createJobForPaidOrder(payment.orderId)
        .catch(() => undefined);
    }

    return result;
  }
}
