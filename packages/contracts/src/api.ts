import type { ColorMode, PaperSize, PaymentMethod, ShopStatus } from "./enums";

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  correlationId: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    statusCode: number;
    details?: unknown;
  };
  correlationId?: string;
}

export interface PrintOptionsContract {
  colorMode: ColorMode;
  paperSize: PaperSize;
  copies: number;
  duplex: boolean;
}

export interface ShopCapabilitiesContract {
  bw: boolean;
  color: boolean;
  duplex: boolean;
  scan?: boolean;
  xerox?: boolean;
  paperSizes: PaperSize[];
}

export type ShopPricingMatrixContract = Record<PaperSize, Record<ColorMode, number>>;

export interface PublicShopProfileContract {
  id: string;
  slug: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  status: ShopStatus;
  rating: number;
  completedOrdersLabel: string;
  bannerImageUrl: string;
  counterCodeHint: string;
  services: ShopCapabilitiesContract;
}

export interface CreateQuoteContract {
  uploadId: string;
  options: PrintOptionsContract;
}

export interface QuoteResponseContract {
  quoteId: string;
  uploadId: string;
  shopId: string;
  pageCount: number;
  copies: number;
  unitPricePaise: number;
  totalAmountPaise: number;
  currency: "INR";
  pricingVersion: number;
  options: PrintOptionsContract;
  expiresAt: string;
}

export interface CreateOrderContract {
  uploadId: string;
  quoteId: string;
  paymentMethod: PaymentMethod;
}
