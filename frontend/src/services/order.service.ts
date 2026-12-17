import { formatCurrency, formatTimeLabel } from "@/lib/utils";
import { MOCK_ORDERS } from "@/mocks/orders";
import type {
  MockOrder,
  OrderStatus,
  OrderTimelineStep,
  PaymentMethod,
} from "@/types/order";
import type { PrintOptions } from "@/types/printing";
import type { Shop } from "@/types/shop";

const SESSION_ORDERS_KEY = "smartprint_demo_orders_v1";

function readSessionOrders(): Record<string, MockOrder> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(SESSION_ORDERS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, MockOrder>;
  } catch {
    return {};
  }
}

function writeSessionOrders(orders: Record<string, MockOrder>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_ORDERS_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage quota issues in prototype mode
  }
}

function generateMockOrderId(existingIds: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const num = Math.floor(10000 + Math.random() * 89999);
    const candidate = `SPT${num}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `SPT${Date.now().toString().slice(-5)}`;
}

export interface CreateMockOrderInput {
  shop: Shop;
  documentName: string;
  pageCount: number;
  printOptions: PrintOptions;
  estimatedTotal: number;
  paymentMethod: PaymentMethod;
}

export const orderService = {
  createMockOrder(input: CreateMockOrderInput): MockOrder {
    const sessionOrders = readSessionOrders();
    const existingIds = new Set<string>([
      ...MOCK_ORDERS.map((o) => o.orderId),
      ...Object.keys(sessionOrders),
    ]);

    const orderId = generateMockOrderId(existingIds);
    const nowLabel = formatTimeLabel();
    const isOnline = input.paymentMethod === "ONLINE";

    const order: MockOrder = {
      orderId,
      shopId: input.shop.id,
      shopSlug: input.shop.slug,
      shopName: input.shop.name,
      shopLocation: `${input.shop.addressLine}, ${input.shop.city}, ${input.shop.state}`,
      documentName: input.documentName,
      pageCount: input.pageCount,
      printOptions: { ...input.printOptions },
      estimatedTotal: input.estimatedTotal,
      paymentMethod: input.paymentMethod,
      status: isOnline ? "PRINTING" : "COUNTER_PAYMENT_PENDING",
      createdAtLabel: nowLabel,
      paymentVerifiedAtLabel: isOnline ? nowLabel : null,
      collectionInstruction: isOnline
        ? `Show Order ID ${orderId} at ${input.shop.name} (${input.shop.counterCodeHint}) to collect your prints.`
        : `Pay ${formatCurrency(input.estimatedTotal)} at ${input.shop.name} (${input.shop.counterCodeHint}) to start printing and collect.`,
      isDemo: true,
    };

    sessionOrders[orderId] = order;
    writeSessionOrders(sessionOrders);
    return order;
  },

  getOrderById(orderId: string): MockOrder | null {
    const normalized = orderId.trim().toUpperCase();
    const sessionOrders = readSessionOrders();
    if (sessionOrders[normalized]) {
      return sessionOrders[normalized];
    }
    return MOCK_ORDERS.find((o) => o.orderId.toUpperCase() === normalized) ?? null;
  },

  updateOrderStatus(orderId: string, status: OrderStatus): MockOrder | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;

    const updated: MockOrder = {
      ...existing,
      status,
      paymentVerifiedAtLabel:
        existing.paymentVerifiedAtLabel ??
        (status === "PRINTING" || status === "READY_FOR_COLLECTION"
          ? formatTimeLabel()
          : null),
      assistanceMessage:
        status === "FAILED_ASSISTANCE_REQUIRED"
          ? "Simulated printer interruption / paper jam detected. Please show your Order ID at the shop counter for assistance."
          : undefined,
      collectionInstruction:
        status === "READY_FOR_COLLECTION"
          ? `Your prints are ready! Collect from ${existing.shopName} using Order ID ${existing.orderId}.`
          : status === "FAILED_ASSISTANCE_REQUIRED"
            ? `Please approach the ${existing.shopName} counter with Order ID ${existing.orderId} for immediate help.`
            : existing.collectionInstruction,
    };

    const sessionOrders = readSessionOrders();
    sessionOrders[updated.orderId.toUpperCase()] = updated;
    writeSessionOrders(sessionOrders);
    return updated;
  },

  getNextDemoStatus(order: MockOrder): OrderStatus | null {
    switch (order.status) {
      case "ORDER_PLACED":
        return order.paymentMethod === "ONLINE"
          ? "PAYMENT_VERIFIED"
          : "COUNTER_PAYMENT_PENDING";
      case "PAYMENT_VERIFIED":
      case "COUNTER_PAYMENT_PENDING":
        return "PRINTING";
      case "PRINTING":
        return "READY_FOR_COLLECTION";
      default:
        return null;
    }
  },

  buildTimeline(order: MockOrder): OrderTimelineStep[] {
    const isFailed = order.status === "FAILED_ASSISTANCE_REQUIRED";
    const isCounter = order.paymentMethod === "COUNTER";

    const step2Label = isCounter
      ? order.status === "COUNTER_PAYMENT_PENDING"
        ? "Pay at Counter Pending"
        : "Counter Payment Confirmed"
      : "Payment Verified (Demo)";

    const step2Done =
      order.status === "PAYMENT_VERIFIED" ||
      order.status === "PRINTING" ||
      order.status === "READY_FOR_COLLECTION" ||
      (isFailed && Boolean(order.paymentVerifiedAtLabel));

    const step2Current =
      order.status === "COUNTER_PAYMENT_PENDING" ||
      order.status === "ORDER_PLACED";

    const step3State: OrderTimelineStep["state"] = isFailed
      ? "error"
      : order.status === "READY_FOR_COLLECTION"
        ? "completed"
        : order.status === "PRINTING"
          ? "current"
          : "upcoming";

    const step4State: OrderTimelineStep["state"] =
      order.status === "READY_FOR_COLLECTION" ? "completed" : "upcoming";

    return [
      {
        key: "ORDER_PLACED",
        label: "Order Placed",
        description: `${order.documentName} (${order.pageCount} pages × ${order.printOptions.copies})`,
        timestampLabel: order.createdAtLabel,
        state: "completed",
      },
      {
        key: "PAYMENT",
        label: step2Label,
        description: isCounter
          ? `Pay ${formatCurrency(order.estimatedTotal)} at shop counter`
          : "Mock online payment confirmed",
        timestampLabel: order.paymentVerifiedAtLabel,
        state: step2Done ? "completed" : step2Current ? "current" : "upcoming",
      },
      {
        key: "PRINTING",
        label: isFailed ? "Printing Interrupted" : "Printing",
        description: isFailed
          ? "Assistance needed at counter"
          : order.status === "PRINTING"
            ? "In progress at shop printer..."
            : order.status === "READY_FOR_COLLECTION"
              ? "Printed successfully"
              : "Waiting in print queue",
        timestampLabel:
          order.status === "PRINTING" ? "In progress..." : null,
        state: step3State,
      },
      {
        key: "READY",
        label: "Ready for Collection",
        description: `Collect with Order ID ${order.orderId}`,
        timestampLabel:
          order.status === "READY_FOR_COLLECTION" ? "Ready now" : null,
        state: step4State,
      },
    ];
  },
};
