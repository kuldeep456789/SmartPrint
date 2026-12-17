"use client";

import { useCustomerStore } from "@/stores/customer-store";
import { getShopBySlug } from "@/services/shop.service";

export function useCustomerWorkflow() {
  const shopSlug = useCustomerStore((s) => s.shopSlug);
  const activeShop = useCustomerStore((s) => s.activeShop);
  const document = useCustomerStore((s) => s.document);
  const printOptions = useCustomerStore((s) => s.printOptions);
  const paymentMethod = useCustomerStore((s) => s.paymentMethod);
  const serverQuote = useCustomerStore((s) => s.serverQuote);
  const lastPaymentResult = useCustomerStore((s) => s.lastPaymentResult);

  const shop = activeShop ?? (shopSlug ? getShopBySlug(shopSlug) : null);

  return {
    shop,
    shopSlug,
    document,
    printOptions,
    paymentMethod,
    serverQuote,
    lastPaymentResult,
  };
}
