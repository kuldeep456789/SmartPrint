import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { PrismaService } from "@/database/prisma.service";
import { PrintJobsService } from "@/modules/print-jobs/print-jobs.service";
import type { CancelShopOrderDto } from "./dto/order-action.dto";
import { ShopkeeperShopService } from "@/modules/shops/shopkeeper-shop.service";

@Injectable()
export class ShopkeeperOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shopService: ShopkeeperShopService,
    @Optional() private readonly printJobsService?: PrintJobsService
  ) {}

  async listOrders(userId: string, status?: OrderStatus) {
    const shop = await this.shopService.requireOwnedShop(userId);

    const orders = await this.prisma.printOrder.findMany({
      where: {
        shopId: shop.id,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        upload: {
          select: { originalFilename: true, pageCount: true },
        },
        quote: {
          select: { optionsJson: true, copies: true, unitPricePaise: true },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, provider: true, verifiedAt: true },
        },
      },
    });

    return {
      shopId: shop.id,
      orders: orders.map((order) => ({
        orderId: order.id,
        orderCode: order.orderCode,
        status: order.status,
        paymentMethod: order.paymentMethod,
        amountPaise: order.amountPaise,
        currency: order.currency,
        documentName: order.upload.originalFilename,
        pageCount: order.upload.pageCount,
        copies: order.quote.copies,
        printOptions: order.quote.optionsJson,
        paymentStatus: order.payments[0]?.status ?? null,
        acknowledgedAt: order.acknowledgedAt?.toISOString() ?? null,
        cancelledAt: order.cancelledAt?.toISOString() ?? null,
        createdAt: order.createdAt.toISOString(),
      })),
    };
  }

  async getOrderDetail(userId: string, orderIdOrCode: string) {
    const shop = await this.shopService.requireOwnedShop(userId);

    const order = await this.prisma.printOrder.findFirst({
      where: {
        shopId: shop.id,
        OR: [
          { id: orderIdOrCode },
          { orderCode: orderIdOrCode.trim().toUpperCase() },
        ],
      },
      include: {
        upload: {
          select: { originalFilename: true, pageCount: true, originalSizeBytes: true },
        },
        quote: {
          select: {
            optionsJson: true,
            copies: true,
            unitPricePaise: true,
            pricingVersion: true,
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, provider: true, verifiedAt: true },
        },
        statusEvents: {
          orderBy: { createdAt: "asc" },
          select: {
            status: true,
            note: true,
            actorType: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: "ORDER_NOT_FOUND",
        message: "Order not found for your shop.",
      });
    }

    return {
      orderId: order.id,
      orderCode: order.orderCode,
      status: order.status,
      paymentMethod: order.paymentMethod,
      amountPaise: order.amountPaise,
      currency: order.currency,
      acknowledgedAt: order.acknowledgedAt?.toISOString() ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      cancelReason: order.cancelReason,
      createdAt: order.createdAt.toISOString(),
      document: {
        fileName: order.upload.originalFilename,
        pageCount: order.upload.pageCount,
        sizeBytes: order.upload.originalSizeBytes,
      },
      printOptions: order.quote.optionsJson,
      copies: order.quote.copies,
      unitPricePaise: order.quote.unitPricePaise,
      pricingVersion: order.quote.pricingVersion,
      payment: order.payments[0]
        ? {
            provider: order.payments[0].provider,
            status: order.payments[0].status,
            verifiedAt: order.payments[0].verifiedAt?.toISOString() ?? null,
          }
        : null,
      timeline: order.statusEvents.map((e) => ({
        status: e.status,
        note: e.note,
        actorType: e.actorType,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  async acknowledgeOrder(userId: string, orderIdOrCode: string) {
    const shop = await this.shopService.requireOwnedShop(userId);

    const order = await this.prisma.printOrder.findFirst({
      where: {
        shopId: shop.id,
        OR: [
          { id: orderIdOrCode },
          { orderCode: orderIdOrCode.trim().toUpperCase() },
        ],
      },
      include: {
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: "ORDER_NOT_FOUND",
        message: "Order not found for your shop.",
      });
    }

    // Never allow shopkeeper to forge online payment success on an unpaid ONLINE order
    if (
      order.paymentMethod === PaymentMethod.ONLINE &&
      order.status === OrderStatus.AWAITING_PAYMENT
    ) {
      throw new ConflictException({
        code: "ONLINE_PAYMENT_NOT_VERIFIED",
        message:
          "Cannot acknowledge an online order before verified provider webhook confirms payment.",
      });
    }

    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.EXPIRED
    ) {
      throw new ConflictException({
        code: "ORDER_TERMINAL",
        message: `Cannot acknowledge order in state ${order.status}.`,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      let nextStatus = order.status;

      // For COUNTER orders, shopkeeper acknowledgment authorizes counter payment
      if (
        order.paymentMethod === PaymentMethod.COUNTER &&
        order.status === OrderStatus.PAYMENT_PENDING
      ) {
        nextStatus = OrderStatus.PAID;
        if (order.payments[0]) {
          await tx.payment.update({
            where: { id: order.payments[0].id },
            data: {
              provider: "COUNTER_AUTHORIZED",
              status: PaymentStatus.SUCCEEDED,
              verifiedAt: now,
            },
          });
        }
      }

      const saved = await tx.printOrder.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          acknowledgedAt: order.acknowledgedAt ?? now,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          status: nextStatus,
          actorType: "SHOPKEEPER",
          actorId: userId,
          note:
            order.paymentMethod === PaymentMethod.COUNTER
              ? "Counter payment confirmed and order acknowledged by shopkeeper."
              : "Paid online order acknowledged by shopkeeper.",
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "ORDER_ACKNOWLEDGED",
          metadataJson: { orderId: order.id, orderCode: order.orderCode, nextStatus },
        },
      });

      return saved;
    });

    if (updated.status === OrderStatus.PAID) {
      await this.printJobsService
        ?.createJobForPaidOrder(updated.id)
        .catch(() => undefined);
    }

    return {
      orderId: updated.id,
      orderCode: updated.orderCode,
      status: updated.status,
      acknowledgedAt: updated.acknowledgedAt?.toISOString() ?? null,
    };
  }

  async cancelOrder(
    userId: string,
    orderIdOrCode: string,
    dto: CancelShopOrderDto
  ) {
    const shop = await this.shopService.requireOwnedShop(userId);

    const order = await this.prisma.printOrder.findFirst({
      where: {
        shopId: shop.id,
        OR: [
          { id: orderIdOrCode },
          { orderCode: orderIdOrCode.trim().toUpperCase() },
        ],
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: "ORDER_NOT_FOUND",
        message: "Order not found for your shop.",
      });
    }

    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.EXPIRED
    ) {
      throw new ConflictException({
        code: "ORDER_ALREADY_TERMINAL",
        message: `Order is already in state ${order.status}.`,
      });
    }

    const reason = dto.reason?.trim() || "Cancelled by shopkeeper";
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.printOrder.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: reason,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          status: OrderStatus.CANCELLED,
          actorType: "SHOPKEEPER",
          actorId: userId,
          note: reason,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId: shop.id,
          actorType: "SHOPKEEPER",
          actorId: userId,
          action: "ORDER_CANCELLED",
          metadataJson: {
            orderId: order.id,
            orderCode: order.orderCode,
            reason,
          },
        },
      });

      return saved;
    });

    await this.printJobsService
      ?.cancelJobForOrder(updated.id, reason)
      .catch(() => undefined);

    return {
      orderId: updated.id,
      orderCode: updated.orderCode,
      status: updated.status,
      cancelledAt: updated.cancelledAt?.toISOString() ?? null,
      cancelReason: updated.cancelReason,
    };
  }
}
