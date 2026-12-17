import { PRICING_LIMITS } from "@/mocks/pricing";
import type { PriceEstimate, PrintOptions } from "@/types/printing";
import type { Shop } from "@/types/shop";

export function getUnitPricePerPage(
  shop: Shop,
  options: Pick<PrintOptions, "paperSize" | "colorMode">
): number {
  const sizePricing = shop.pricing[options.paperSize];
  if (!sizePricing) return 0;
  return sizePricing[options.colorMode] ?? 0;
}

export function calculatePriceEstimate(
  shop: Shop,
  pageCount: number,
  options: PrintOptions
): PriceEstimate {
  const safePages = Math.max(0, Math.floor(pageCount));
  const safeCopies = Math.min(
    PRICING_LIMITS.MAX_COPIES,
    Math.max(PRICING_LIMITS.MIN_COPIES, Math.floor(options.copies || 1))
  );
  const unitPricePerPage = getUnitPricePerPage(shop, options);
  const estimatedTotal = Number(
    (safePages * safeCopies * unitPricePerPage).toFixed(2)
  );

  return {
    unitPricePerPage,
    pageCount: safePages,
    copies: safeCopies,
    duplex: options.duplex,
    estimatedTotal,
    currency: "INR",
    isEstimate: true,
    billingNote: PRICING_LIMITS.DUPLEX_BILLING_NOTE,
  };
}

export function normalizeOptionsForShop(
  shop: Shop,
  current: PrintOptions
): PrintOptions {
  const paperSize = shop.services.paperSizes.includes(current.paperSize)
    ? current.paperSize
    : (shop.services.paperSizes[0] ?? "A4");

  let colorMode = current.colorMode;
  if (colorMode === "COLOR" && !shop.services.color) {
    colorMode = shop.services.bw ? "BW" : "COLOR";
  } else if (colorMode === "BW" && !shop.services.bw) {
    colorMode = shop.services.color ? "COLOR" : "BW";
  }

  const duplex = shop.services.duplex ? current.duplex : false;
  const copies = Math.min(
    PRICING_LIMITS.MAX_COPIES,
    Math.max(PRICING_LIMITS.MIN_COPIES, Math.floor(current.copies || 1))
  );

  return { colorMode, paperSize, copies, duplex };
}
