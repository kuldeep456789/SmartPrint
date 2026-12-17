import type { PrintOptions } from "./printing";

export type PaymentMethod = "ONLINE" | "COUNTER";

export type MockPaymentOutcome = "SUCCESS" | "FAILURE";

export type OrderStatus =
  | "ORDER_PLACED"
  | "PAYMENT_VERIFIED"
  | "COUNTER_PAYMENT_PENDING"
  | "PRINTING"
  | "READY_FOR_COLLECTION"
  | "FAILED_ASSISTANCE_REQUIRED";

export interface OrderTimelineStep {
  key: string;
  label: string;
  description: string;
  timestampLabel: string | null;
  state: "completed" | "current" | "upcoming" | "error";
}

export interface MockOrder {
  orderId: string;
  shopId: string;
  shopSlug: string;
  shopName: string;
  shopLocation: string;
  documentName: string;
  pageCount: number;
  printOptions: PrintOptions;
  estimatedTotal: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAtLabel: string;
  paymentVerifiedAtLabel: string | null;
  collectionInstruction: string;
  assistanceMessage?: string;
  isDemo: true;
}
