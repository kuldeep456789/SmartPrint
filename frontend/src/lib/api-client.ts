import type { PaymentMethod, OrderStatus } from "@/types/order";
import type { PrintOptions } from "@/types/printing";
import type { ColorMode, PaperSize, Shop, ShopStatus } from "@/types/shop";

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly correlationId?: string
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

interface EnvelopeSuccess<T> {
  success: true;
  data: T;
  correlationId: string;
}

interface EnvelopeError {
  success: false;
  error: {
    code: string;
    message: string;
    statusCode: number;
  };
  correlationId?: string;
}

export function getApiBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return raw ? raw.replace(/\/$/, "") : null;
}

export function isBackendApiEnabled(): boolean {
  return Boolean(getApiBaseUrl());
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiClientError(
      500,
      "API_NOT_CONFIGURED",
      "NEXT_PUBLIC_API_BASE_URL is not configured."
    );
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as
    | EnvelopeSuccess<T>
    | EnvelopeError
    | null;

  if (!response.ok || !payload || !payload.success) {
    const err = (payload && !payload.success ? payload.error : null) ?? {
      code: "HTTP_ERROR",
      message: `Request failed with status ${response.status}`,
      statusCode: response.status,
    };
    throw new ApiClientError(
      err.statusCode,
      err.code,
      err.message,
      payload?.correlationId
    );
  }

  return payload.data;
}

export interface ApiShopProfile {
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
  services: {
    bw: boolean;
    color: boolean;
    duplex: boolean;
    scan: boolean;
    xerox: boolean;
    paperSizes: PaperSize[];
  };
}

export interface ApiShopPricing {
  shopId: string;
  slug: string;
  status: ShopStatus;
  currency: "INR";
  pricingVersion: number;
  services: ApiShopProfile["services"];
  pricing: Record<PaperSize, Record<ColorMode, number>>;
}

export interface ApiSessionResponse {
  sessionId: string;
  shopId: string;
  shopSlug: string;
  sessionToken: string;
  expiresAt: string;
}

export interface ApiUploadIntentResponse {
  uploadId: string;
  status: string;
  uploadUrl: string;
  method: "PUT";
  maxSizeBytes: number;
  expiresAt: string;
}

export interface ApiUploadValidationResponse {
  uploadId: string;
  shopId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  status: string;
  expiresAt: string;
}

export interface ApiQuoteResponse {
  quoteId: string;
  uploadId: string;
  shopId: string;
  pageCount: number;
  copies: number;
  unitPricePaise: number;
  totalAmountPaise: number;
  currency: "INR";
  pricingVersion: number;
  options: PrintOptions;
  expiresAt: string;
}

export interface ApiCreateOrderResponse {
  orderId: string;
  orderCode: string;
  status: string;
  amountPaise: number;
  currency: "INR";
  paymentMethod: PaymentMethod;
  orderAccessToken?: string;
  idempotentReplay?: boolean;
}

export interface ApiPaymentIntentResponse {
  paymentId: string;
  orderId: string;
  provider: string;
  providerReference: string;
  amountPaise: number;
  currency: "INR";
  status: string;
  checkoutMode?: string;
  isDevelopmentStub: boolean;
  clientPayload?: Record<string, unknown>;
}

export interface ApiOrderDetailsResponse {
  orderId: string;
  orderCode: string;
  status: string;
  paymentMethod: PaymentMethod;
  amountPaise: number;
  currency: "INR";
  createdAt: string;
  shop: {
    id: string;
    slug: string;
    name: string;
    addressLine: string;
    city: string;
    state: string;
    counterCodeHint: string;
  };
  document: {
    fileName: string;
    pageCount: number | null;
  };
  printOptions: PrintOptions;
  unitPricePaise: number;
  copies: number;
  payment: {
    provider: string;
    status: string;
    verifiedAt: string | null;
  } | null;
  timeline: Array<{
    status: string;
    note: string | null;
    createdAt: string;
  }>;
}

export function mapApiShopToFrontend(
  profile: ApiShopProfile,
  pricing: ApiShopPricing
): Shop {
  const status: Shop["status"] =
    profile.status === "ACTIVE"
      ? "ACTIVE"
      : profile.status === "BUSY"
        ? "BUSY"
        : "OFFLINE";

  return {
    id: profile.id,
    slug: profile.slug,
    name: profile.name,
    addressLine: profile.addressLine,
    city: profile.city,
    state: profile.state,
    status,
    rating: profile.rating,
    completedOrdersLabel: profile.completedOrdersLabel,
    bannerImageUrl: profile.bannerImageUrl,
    counterCodeHint: profile.counterCodeHint,
    services: profile.services,
    pricing: {
      A4: {
        BW: pricing.pricing.A4.BW / 100,
        COLOR: pricing.pricing.A4.COLOR / 100,
      },
      A3: {
        BW: pricing.pricing.A3.BW / 100,
        COLOR: pricing.pricing.A3.COLOR / 100,
      },
    },
  };
}

export const apiClient = {
  async fetchShopWithPricing(slug: string): Promise<Shop | null> {
    try {
      const [profile, pricing] = await Promise.all([
        apiRequest<ApiShopProfile>(
          `/public/shops/${encodeURIComponent(slug)}`
        ),
        apiRequest<ApiShopPricing>(
          `/public/shops/${encodeURIComponent(slug)}/pricing`
        ),
      ]);
      return mapApiShopToFrontend(profile, pricing);
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 404) {
        return null;
      }
      throw error;
    }
  },

  createCustomerSession(shopSlug: string): Promise<ApiSessionResponse> {
    return apiRequest<ApiSessionResponse>("/customer-sessions", {
      method: "POST",
      body: JSON.stringify({ shopSlug }),
    });
  },

  createUploadIntent(
    sessionToken: string,
    file: File
  ): Promise<ApiUploadIntentResponse> {
    return apiRequest<ApiUploadIntentResponse>("/uploads", {
      method: "POST",
      headers: { "x-customer-session": sessionToken },
      body: JSON.stringify({
        fileName: file.name,
        fileSizeBytes: file.size,
        mimeType: file.type || "application/pdf",
      }),
    });
  },

  async uploadPdfToSignedUrl(uploadUrl: string, file: File): Promise<void> {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: file,
    });
    if (!res.ok) {
      throw new ApiClientError(
        res.status,
        "SIGNED_UPLOAD_FAILED",
        `Failed to upload PDF bytes (HTTP ${res.status}).`
      );
    }
  },

  completeUpload(
    sessionToken: string,
    uploadId: string
  ): Promise<ApiUploadValidationResponse> {
    return apiRequest<ApiUploadValidationResponse>(
      `/uploads/${encodeURIComponent(uploadId)}/complete`,
      {
        method: "POST",
        headers: { "x-customer-session": sessionToken },
      }
    );
  },

  createServerQuote(
    sessionToken: string,
    uploadId: string,
    options: PrintOptions
  ): Promise<ApiQuoteResponse> {
    return apiRequest<ApiQuoteResponse>("/print-orders/quote", {
      method: "POST",
      headers: { "x-customer-session": sessionToken },
      body: JSON.stringify({ uploadId, options }),
    });
  },

  createOrder(
    sessionToken: string,
    payload: { uploadId: string; quoteId: string; paymentMethod: PaymentMethod },
    idempotencyKey: string
  ): Promise<ApiCreateOrderResponse> {
    return apiRequest<ApiCreateOrderResponse>("/print-orders", {
      method: "POST",
      headers: {
        "x-customer-session": sessionToken,
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    });
  },

  createPaymentIntent(
    orderId: string,
    orderAccessToken: string,
    idempotencyKey: string
  ): Promise<ApiPaymentIntentResponse> {
    return apiRequest<ApiPaymentIntentResponse>("/payments/create", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${orderAccessToken}`,
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({ orderId }),
    });
  },

  getOrderDetails(
    orderIdOrCode: string,
    orderAccessToken: string
  ): Promise<ApiOrderDetailsResponse> {
    return apiRequest<ApiOrderDetailsResponse>(
      `/print-orders/${encodeURIComponent(orderIdOrCode)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${orderAccessToken}`,
        },
      }
    );
  },
};

export function mapBackendOrderStatusToUiNote(status: string): OrderStatus {
  switch (status) {
    case "PAID":
      return "PAYMENT_VERIFIED";
    case "PAYMENT_PENDING":
      return "COUNTER_PAYMENT_PENDING";
    case "AWAITING_PAYMENT":
      return "ORDER_PLACED";
    default:
      return "FAILED_ASSISTANCE_REQUIRED";
  }
}
