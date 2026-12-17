import { ConflictException } from "@nestjs/common";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import type { PrismaService } from "../../src/database/prisma.service";
import { ShopkeeperOrdersService } from "../../src/modules/orders/shopkeeper-orders.service";
import type { ShopkeeperShopService } from "../../src/modules/shops/shopkeeper-shop.service";

describe("ShopkeeperOrdersService", () => {
  it("never allows shopkeeper to acknowledge an unpaid ONLINE order", async () => {
    const prisma = {
      printOrder: {
        findFirst: jest.fn().mockResolvedValue({
          id: "ord_online_unpaid",
          orderCode: "SPT11111",
          shopId: "shop_1",
          paymentMethod: PaymentMethod.ONLINE,
          status: OrderStatus.AWAITING_PAYMENT,
          payments: [],
        }),
      },
    } as unknown as PrismaService;

    const shopService = {
      requireOwnedShop: jest.fn().mockResolvedValue({ id: "shop_1" }),
    } as unknown as ShopkeeperShopService;

    const service = new ShopkeeperOrdersService(prisma, shopService);

    await expect(
      service.acknowledgeOrder("user_1", "ord_online_unpaid")
    ).rejects.toThrow(ConflictException);
  });

  it("allows shopkeeper to authorize and acknowledge a COUNTER order", async () => {
    const order = {
      id: "ord_counter",
      orderCode: "SPT22222",
      shopId: "shop_1",
      paymentMethod: PaymentMethod.COUNTER,
      status: OrderStatus.PAYMENT_PENDING,
      acknowledgedAt: null,
      payments: [{ id: "pay_c1" }],
    };

    const prisma = {
      printOrder: {
        findFirst: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          ...order,
          ...data,
        })),
      },
      payment: {
        update: jest.fn().mockResolvedValue({}),
      },
      orderStatusEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(prisma)
      ),
    } as unknown as PrismaService;

    const shopService = {
      requireOwnedShop: jest.fn().mockResolvedValue({ id: "shop_1" }),
    } as unknown as ShopkeeperShopService;

    const service = new ShopkeeperOrdersService(prisma, shopService);
    const result = await service.acknowledgeOrder("user_1", "ord_counter");

    expect(result.status).toBe(OrderStatus.PAID);
    expect(result.acknowledgedAt).toBeTruthy();
  });
});
