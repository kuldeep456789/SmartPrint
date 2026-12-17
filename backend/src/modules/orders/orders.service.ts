import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  QuoteStatus,
  UploadStatus,
} from "@prisma/client";
import { randomInt } from "node:crypto";
import type { AuthenticatedCustomerSession } from "@/common/decorators/current-session.decorator";
import {
  generateOpaqueToken,
  safeEqualStrings,
  sha256Hex,
} from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import { ShopsService } from "@/modules/shops/shops.service";
import type { CreateOrderDto } from "./dto/create-order.dto";

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shopsService: ShopsService
  ) {}

  private generateOrderCode(): string {
    const num = randomInt(10000, 99999);
    return `SPT${num}`;
  }

  async createOrder(
    session: AuthenticatedCustomerSession,
    dto: CreateOrderDto,
    idempotencyKey?: string
  ) {
    if (idempotencyKey) {
      const existing = await this.prisma.printOrder.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        if (
          existing.shopId !== session.shopId ||
          existing.uploadId !== dto.uploadId ||
          existing.quoteId !== dto.quoteId
        ) {
          throw new ConflictException({
            code: "IDEMPOTENCY_KEY_MISMATCH",
            message:
              "Idempotency-Key was already used for a different order payload.",
          });
        }
        return {
          orderId: existing.id,
          orderCode: existing.orderCode,
          status: existing.status,
          amountPaise: existing.amountPaise,
          currency: existing.currency,
          paymentMethod: existing.paymentMethod,
          idempotentReplay: true,
        };
      }
    }

    await this.shopsService.assertShopActiveById(session.shopId);

    const upload = await this.prisma.documentUpload.findUnique({
      where: { id: dto.uploadId },
    });
    if (!upload) {
      throw new NotFoundException({
        code: "UPLOAD_NOT_FOUND",
        message: "Upload not found.",
      });
    }
    if (upload.sessionId !== session.id || upload.shopId !== session.shopId) {
      throw new ForbiddenException({
        code: "UPLOAD_FORBIDDEN",
        message: "Upload does not belong to this customer session.",
      });
    }
    if (upload.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException({
        code: "UPLOAD_EXPIRED",
        message: "Upload has expired.",
      });
    }
    if (upload.status !== UploadStatus.VALIDATED || !upload.pageCount) {
      throw new ConflictException({
        code: "UPLOAD_NOT_READY",
        message: "Upload is not in VALIDATED state.",
      });
    }

    const quote = await this.prisma.printQuote.findUnique({
      where: { id: dto.quoteId },
    });
    if (!quote) {
      throw new NotFoundException({
        code: "QUOTE_NOT_FOUND",
        message: "Price quote not found.",
      });
    }
    if (quote.uploadId !== upload.id || quote.shopId !== session.shopId) {
      throw new ForbiddenException({
        code: "QUOTE_MISMATCH",
        message: "Quote does not match this upload or shop.",
      });
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      await this.prisma.printQuote.update({
        where: { id: quote.id },
        data: { status: QuoteStatus.EXPIRED },
      });
      throw new ConflictException({
        code: "QUOTE_EXPIRED",
        message: "Quote has expired. Please request a fresh price quote.",
      });
    }
    if (quote.status !== QuoteStatus.VALID) {
      throw new ConflictException({
        code: "QUOTE_ALREADY_USED",
        message: `Quote is in state ${quote.status} and cannot be reused.`,
      });
    }

    const orderAccessToken = generateOpaqueToken(32);
    const accessTokenHash = sha256Hex(orderAccessToken);
    const initialStatus =
      dto.paymentMethod === PaymentMethod.ONLINE
        ? OrderStatus.AWAITING_PAYMENT
        : OrderStatus.PAYMENT_PENDING;

    const createdOrder = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.printQuote.updateMany({
        where: { id: quote.id, status: QuoteStatus.VALID },
        data: { status: QuoteStatus.CONSUMED },
      });

      if (consumed.count !== 1) {
        throw new ConflictException({
          code: "QUOTE_ALREADY_USED",
          message: "Quote has already been consumed by another order.",
        });
      }

      const orderCode = this.generateOrderCode();
      const order = await tx.printOrder.create({
        data: {
          orderCode,
          shopId: session.shopId,
          uploadId: upload.id,
          quoteId: quote.id,
          paymentMethod: dto.paymentMethod,
          status: initialStatus,
          amountPaise: quote.amountPaise,
          currency: quote.currency,
          accessTokenHash,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      await tx.payment.create({
        data: {
          orderId: order.id,
          provider:
            dto.paymentMethod === PaymentMethod.COUNTER
              ? "COUNTER"
              : "UNASSIGNED",
          amountPaise: quote.amountPaise,
          currency: quote.currency,
          status: PaymentStatus.CREATED,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          status: initialStatus,
          note:
            dto.paymentMethod === PaymentMethod.ONLINE
              ? "Order created; awaiting verified online payment."
              : "Order created; pay at shop counter to authorize printing.",
        },
      });

      return order;
    });

    return {
      orderId: createdOrder.id,
      orderCode: createdOrder.orderCode,
      status: createdOrder.status,
      amountPaise: createdOrder.amountPaise,
      currency: createdOrder.currency,
      paymentMethod: createdOrder.paymentMethod,
      orderAccessToken,
    };
  }

  async getOrderForCustomer(orderIdOrCode: string, accessToken: string) {
    const order = await this.prisma.printOrder.findFirst({
      where: {
        OR: [
          { id: orderIdOrCode },
          { orderCode: orderIdOrCode.trim().toUpperCase() },
        ],
      },
      include: {
        shop: {
          select: {
            id: true,
            slug: true,
            name: true,
            addressLine: true,
            city: true,
            state: true,
            counterCodeHint: true,
          },
        },
        upload: {
          select: {
            originalFilename: true,
            pageCount: true,
          },
        },
        quote: {
          select: {
            optionsJson: true,
            copies: true,
            unitPricePaise: true,
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            provider: true,
            status: true,
            verifiedAt: true,
          },
        },
        statusEvents: {
          orderBy: { createdAt: "asc" },
          select: {
            status: true,
            note: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: "ORDER_NOT_FOUND",
        message: "Order not found.",
      });
    }

    const providedHash = sha256Hex(accessToken);
    if (!safeEqualStrings(providedHash, order.accessTokenHash)) {
      throw new ForbiddenException({
        code: "ORDER_ACCESS_DENIED",
        message: "Invalid order access credential.",
      });
    }

    const latestPayment = order.payments[0] ?? null;

    return {
      orderId: order.id,
      orderCode: order.orderCode,
      status: order.status,
      paymentMethod: order.paymentMethod,
      amountPaise: order.amountPaise,
      currency: order.currency,
      createdAt: order.createdAt.toISOString(),
      shop: order.shop,
      document: {
        fileName: order.upload.originalFilename,
        pageCount: order.upload.pageCount,
      },
      printOptions: order.quote.optionsJson,
      unitPricePaise: order.quote.unitPricePaise,
      copies: order.quote.copies,
      payment: latestPayment
        ? {
            provider: latestPayment.provider,
            status: latestPayment.status,
            verifiedAt: latestPayment.verifiedAt?.toISOString() ?? null,
          }
        : null,
      timeline: order.statusEvents.map((ev) => ({
        status: ev.status,
        note: ev.note,
        createdAt: ev.createdAt.toISOString(),
      })),
    };
  }
}
