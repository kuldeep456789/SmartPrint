import { calculatePriceEstimate, normalizeOptionsForShop } from "@/lib/pricing";
import type { PriceEstimate, PrintOptions } from "@/types/printing";
import type { Shop } from "@/types/shop";

export const pricingService = {
  getEstimate(shop: Shop, pageCount: number, options: PrintOptions): PriceEstimate {
    return calculatePriceEstimate(shop, pageCount, options);
  },

  normalizeForShop(shop: Shop, options: PrintOptions): PrintOptions {
    return normalizeOptionsForShop(shop, options);
  },
};
