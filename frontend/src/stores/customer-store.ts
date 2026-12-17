"use client";

import { create } from "zustand";
import type { ApiQuoteResponse } from "@/lib/api-client";
import { normalizeOptionsForShop } from "@/lib/pricing";
import type { SelectedDocument } from "@/types/document";
import type { MockPaymentOutcome, PaymentMethod } from "@/types/order";
import type { PrintOptions } from "@/types/printing";
import type { Shop } from "@/types/shop";

export interface LastPaymentResult {
  outcome: MockPaymentOutcome;
  paymentMethod: PaymentMethod;
  orderId: string | null;
  orderCode?: string | null;
  amount: number;
  failureReason?: string;
  timestampLabel: string;
  backendMode?: boolean;
  providerName?: string;
  providerReference?: string;
  isDevelopmentStub?: boolean;
}

interface CustomerWorkflowState {
  shopSlug: string | null;
  activeShop: Shop | null;
  sessionToken: string | null;
  uploadId: string | null;
  document: SelectedDocument;
  printOptions: PrintOptions;
  serverQuote: ApiQuoteResponse | null;
  paymentMethod: PaymentMethod | null;
  orderId: string | null;
  lastPaymentResult: LastPaymentResult | null;

  selectShop: (shop: Shop) => void;
  setSessionToken: (token: string | null) => void;
  setUploadId: (uploadId: string | null) => void;
  setDocument: (doc: SelectedDocument) => void;
  clearDocument: () => void;
  setPrintOptions: (options: Partial<PrintOptions>) => void;
  setServerQuote: (quote: ApiQuoteResponse | null) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setLastPaymentResult: (result: LastPaymentResult) => void;
  resetOrderFlow: () => void;
}

const EMPTY_DOCUMENT: SelectedDocument = {
  file: null,
  fileName: null,
  pageCount: 0,
  fileSize: 0,
  mimeType: null,
  parsedAt: null,
};

const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  colorMode: "BW",
  paperSize: "A4",
  copies: 1,
  duplex: false,
};

const ORDER_TOKENS_KEY = "smartprint_order_access_tokens_v1";

export function saveOrderAccessToken(
  orderId: string,
  orderCode: string,
  token: string
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(ORDER_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[orderId] = token;
    map[orderCode.toUpperCase()] = token;
    window.sessionStorage.setItem(ORDER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getOrderAccessToken(orderIdOrCode: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ORDER_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[orderIdOrCode] ?? map[orderIdOrCode.toUpperCase()] ?? null;
  } catch {
    return null;
  }
}

export const useCustomerStore = create<CustomerWorkflowState>((set, get) => ({
  shopSlug: null,
  activeShop: null,
  sessionToken: null,
  uploadId: null,
  document: EMPTY_DOCUMENT,
  printOptions: DEFAULT_PRINT_OPTIONS,
  serverQuote: null,
  paymentMethod: "ONLINE",
  orderId: null,
  lastPaymentResult: null,

  selectShop: (shop) => {
    const prevSlug = get().shopSlug;
    const normalizedOptions = normalizeOptionsForShop(shop, get().printOptions);
    const switched = Boolean(prevSlug && prevSlug !== shop.slug);
    set({
      shopSlug: shop.slug,
      activeShop: shop,
      printOptions: normalizedOptions,
      ...(switched
        ? {
            sessionToken: null,
            uploadId: null,
            serverQuote: null,
            orderId: null,
            lastPaymentResult: null,
          }
        : {}),
    });
  },

  setSessionToken: (sessionToken) => set({ sessionToken }),

  setUploadId: (uploadId) => set({ uploadId, serverQuote: null }),

  setDocument: (document) => set({ document, serverQuote: null }),

  clearDocument: () =>
    set({ document: EMPTY_DOCUMENT, uploadId: null, serverQuote: null }),

  setPrintOptions: (partial) =>
    set((state) => ({
      printOptions: { ...state.printOptions, ...partial },
      serverQuote: null,
    })),

  setServerQuote: (serverQuote) => set({ serverQuote }),

  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),

  setLastPaymentResult: (lastPaymentResult) =>
    set({
      lastPaymentResult,
      orderId: lastPaymentResult.orderId,
    }),

  resetOrderFlow: () =>
    set({
      uploadId: null,
      document: EMPTY_DOCUMENT,
      printOptions: DEFAULT_PRINT_OPTIONS,
      serverQuote: null,
      paymentMethod: "ONLINE",
      orderId: null,
      lastPaymentResult: null,
    }),
}));
