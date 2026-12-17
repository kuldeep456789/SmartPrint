import type {
  ColorMode,
  PaperSize,
  ShopCapabilitiesContract,
  ShopPricingMatrixContract,
  ShopStatus,
} from "@smartprint/contracts";

export type { ColorMode, PaperSize, ShopStatus };

export type ShopServices = ShopCapabilitiesContract;

export type ShopPricingMatrix = ShopPricingMatrixContract;

export interface Shop {
  id: string;
  name: string;
  slug: string;
  addressLine: string;
  city: string;
  state: string;
  status: ShopStatus;
  rating: number;
  completedOrdersLabel: string;
  bannerImageUrl: string;
  counterCodeHint: string;
  services: ShopServices;
  pricing: ShopPricingMatrix;
}
