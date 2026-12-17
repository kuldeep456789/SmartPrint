import { ApiClientError, getApiBaseUrl, isBackendApiEnabled } from "./api-client";
import type { ColorMode, PaperSize, ShopStatus } from "@/types/shop";

export interface ShopkeeperUserProfile {
  id: string;
  email: string;
  fullName: string;
}

export interface ShopkeeperAuthResponse {
  user: ShopkeeperUserProfile;
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}

export interface ShopkeeperPrinterInfo {
  id: string;
  name: string;
  modelName: string | null;
  status: "ONLINE" | "OFFLINE" | "BUSY";
  setupStatus: "PENDING_SETUP" | "CONFIGURED";
  lastReportedStatus?: "ONLINE" | "OFFLINE" | "BUSY" | null;
  lastSeenAt?: string | null;
  capabilities: {
    bw: boolean;
    color: boolean;
    duplex: boolean;
    scan?: boolean;
    xerox?: boolean;
    paperSizes: PaperSize[];
  };
}

export interface ShopkeeperShopProfile {
  id: string;
  slug: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  contactPhone: string | null;
  status: "ACTIVE" | "INACTIVE" | "BUSY";
  maxCopies: number;
  counterCodeHint: string;
  publicUrl: string;
  printer: ShopkeeperPrinterInfo | null;
  pricingCount: number;
}

export interface ShopkeeperPricingData {
  shopId: string;
  slug: string;
  maxCopies: number;
  pricingVersion: number;
  currency: "INR";
  rates: Array<{
    paperSize: PaperSize;
    colorMode: ColorMode;
    pricePerPagePaise: number;
    version: number;
  }>;
  capabilities: ShopkeeperPrinterInfo["capabilities"] | null;
}

export interface ShopkeeperQrData {
  shopId: string;
  slug: string;
  shopName: string;
  shopUrl: string;
  svgMarkup: string;
  pngDataUrl: string;
}

export interface ShopkeeperOrderSummary {
  orderId: string;
  orderCode: string;
  status: string;
  paymentMethod: "ONLINE" | "COUNTER";
  amountPaise: number;
  currency: "INR";
  documentName: string;
  pageCount: number | null;
  copies: number;
  printOptions: {
    paperSize: PaperSize;
    colorMode: ColorMode;
    copies: number;
    duplex: boolean;
  };
  paymentStatus: string | null;
  acknowledgedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface ShopkeeperOrderDetail {
  orderId: string;
  orderCode: string;
  status: string;
  paymentMethod: "ONLINE" | "COUNTER";
  amountPaise: number;
  currency: "INR";
  acknowledgedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  document: {
    fileName: string;
    pageCount: number | null;
    sizeBytes: number;
  };
  printOptions: {
    paperSize: PaperSize;
    colorMode: ColorMode;
    copies: number;
    duplex: boolean;
  };
  copies: number;
  unitPricePaise: number;
  pricingVersion: number;
  payment: {
    provider: string;
    status: string;
    verifiedAt: string | null;
  } | null;
  timeline: Array<{
    status: string;
    note: string | null;
    actorType: string | null;
    createdAt: string;
  }>;
}

const SESSION_KEY = "smartprint_shopkeeper_session_v1";
const DEMO_STATE_KEY = "smartprint_shopkeeper_demo_v1";

export function loadShopkeeperSession(): ShopkeeperAuthResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ShopkeeperAuthResponse) : null;
  } catch {
    return null;
  }
}

export function saveShopkeeperSession(session: ShopkeeperAuthResponse | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

interface EnvelopeSuccess<T> {
  success: true;
  data: T;
  correlationId: string;
}

interface EnvelopeError {
  success: false;
  error: { code: string; message: string; statusCode: number };
  correlationId?: string;
}

async function rawFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiClientError(500, "API_NOT_CONFIGURED", "Backend URL not configured.");
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const payload = (await res.json().catch(() => null)) as
    | EnvelopeSuccess<T>
    | EnvelopeError
    | null;

  if (!res.ok || !payload || !payload.success) {
    const err = (payload && !payload.success ? payload.error : null) ?? {
      code: "HTTP_ERROR",
      message: `Request failed with status ${res.status}`,
      statusCode: res.status,
    };
    throw new ApiClientError(err.statusCode, err.code, err.message, payload?.correlationId);
  }

  return payload.data;
}

async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let session = loadShopkeeperSession();
  if (!session) {
    throw new ApiClientError(401, "AUTH_REQUIRED", "Please log in to continue.");
  }

  try {
    return await rawFetch<T>(path, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${session.accessToken}`,
      },
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.statusCode === 401 && session.refreshToken) {
      try {
        const refreshed = await rawFetch<ShopkeeperAuthResponse>("/shopkeeper/auth/refresh", {
          method: "POST",
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
        saveShopkeeperSession(refreshed);
        session = refreshed;
        return await rawFetch<T>(path, {
          ...init,
          headers: {
            ...(init.headers ?? {}),
            Authorization: `Bearer ${session.accessToken}`,
          },
        });
      } catch {
        saveShopkeeperSession(null);
        throw err;
      }
    }
    throw err;
  }
}

// Local Demo State (used when NEXT_PUBLIC_API_BASE_URL is unset)
interface DemoShopkeeperState {
  user: ShopkeeperUserProfile | null;
  shop: ShopkeeperShopProfile | null;
  pricing: ShopkeeperPricingData | null;
  orders: ShopkeeperOrderDetail[];
}

function defaultDemoOrders(): ShopkeeperOrderDetail[] {
  return [
    {
      orderId: "ord_demo_1",
      orderCode: "SPT12874",
      status: "PAID",
      paymentMethod: "ONLINE",
      amountPaise: 4000,
      currency: "INR",
      acknowledgedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      document: { fileName: "Notes.pdf", pageCount: 10, sizeBytes: 1843200 },
      printOptions: { paperSize: "A4", colorMode: "BW", copies: 2, duplex: false },
      copies: 2,
      unitPricePaise: 200,
      pricingVersion: 1,
      payment: {
        provider: "DEV_STUB",
        status: "SUCCEEDED",
        verifiedAt: new Date(Date.now() - 9 * 60 * 1000).toISOString(),
      },
      timeline: [
        {
          status: "AWAITING_PAYMENT",
          note: "Order placed by customer",
          actorType: "CUSTOMER",
          createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        },
        {
          status: "PAID",
          note: "Payment verified via webhook",
          actorType: "PAYMENT_WEBHOOK",
          createdAt: new Date(Date.now() - 9 * 60 * 1000).toISOString(),
        },
      ],
    },
    {
      orderId: "ord_demo_2",
      orderCode: "SPT12875",
      status: "PAYMENT_PENDING",
      paymentMethod: "COUNTER",
      amountPaise: 6000,
      currency: "INR",
      acknowledgedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
      document: { fileName: "Assignment_Final.pdf", pageCount: 6, sizeBytes: 920400 },
      printOptions: { paperSize: "A4", colorMode: "COLOR", copies: 1, duplex: false },
      copies: 1,
      unitPricePaise: 1000,
      pricingVersion: 1,
      payment: {
        provider: "COUNTER",
        status: "CREATED",
        verifiedAt: null,
      },
      timeline: [
        {
          status: "PAYMENT_PENDING",
          note: "Customer selected pay at counter",
          actorType: "CUSTOMER",
          createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
        },
      ],
    },
  ];
}

function readDemoState(): DemoShopkeeperState {
  if (typeof window === "undefined") {
    return { user: null, shop: null, pricing: null, orders: [] };
  }
  try {
    const raw = window.sessionStorage.getItem(DEMO_STATE_KEY);
    if (raw) return JSON.parse(raw) as DemoShopkeeperState;
  } catch {
    // ignore
  }
  const initial: DemoShopkeeperState = {
    user: { id: "usr_demo", email: "rahul@smartprint.example", fullName: "Rahul Kumar" },
    shop: {
      id: "shop_1001",
      slug: "rahul-xerox",
      name: "Rahul Xerox & Printing",
      addressLine: "Main Market",
      city: "Ranchi",
      state: "Jharkhand",
      contactPhone: "+91 98765 43210",
      status: "ACTIVE",
      maxCopies: 100,
      counterCodeHint: "Counter #1 — Main Desk",
      publicUrl: `${window.location.origin}/s/rahul-xerox`,
      printer: {
        id: "prt_demo",
        name: "Canon imageRUNNER Main",
        modelName: "Canon imageRUNNER 2625i",
        status: "ONLINE",
        setupStatus: "CONFIGURED",
        lastReportedStatus: "ONLINE",
        lastSeenAt: new Date().toISOString(),
        capabilities: {
          bw: true,
          color: true,
          duplex: true,
          scan: true,
          xerox: true,
          paperSizes: ["A4", "A3"],
        },
      },
      pricingCount: 4,
    },
    pricing: {
      shopId: "shop_1001",
      slug: "rahul-xerox",
      maxCopies: 100,
      pricingVersion: 1,
      currency: "INR",
      rates: [
        { paperSize: "A4", colorMode: "BW", pricePerPagePaise: 200, version: 1 },
        { paperSize: "A4", colorMode: "COLOR", pricePerPagePaise: 1000, version: 1 },
        { paperSize: "A3", colorMode: "BW", pricePerPagePaise: 500, version: 1 },
        { paperSize: "A3", colorMode: "COLOR", pricePerPagePaise: 2000, version: 1 },
      ],
      capabilities: {
        bw: true,
        color: true,
        duplex: true,
        scan: true,
        xerox: true,
        paperSizes: ["A4", "A3"],
      },
    },
    orders: defaultDemoOrders(),
  };
  writeDemoState(initial);
  return initial;
}

function writeDemoState(state: DemoShopkeeperState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export const shopkeeperApi = {
  async register(input: { email: string; password: string; fullName: string }) {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      state.user = { id: "usr_demo", email: input.email, fullName: input.fullName };
      state.shop = null;
      writeDemoState(state);
      const demoAuth: ShopkeeperAuthResponse = {
        user: state.user,
        accessToken: "demo-access",
        accessExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshToken: "demo-refresh",
        refreshExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
      };
      saveShopkeeperSession(demoAuth);
      return demoAuth;
    }

    const res = await rawFetch<ShopkeeperAuthResponse>("/shopkeeper/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    saveShopkeeperSession(res);
    return res;
  },

  async login(input: { email: string; password: string }) {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const user = state.user ?? {
        id: "usr_demo",
        email: input.email,
        fullName: "Rahul Kumar",
      };
      const demoAuth: ShopkeeperAuthResponse = {
        user,
        accessToken: "demo-access",
        accessExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshToken: "demo-refresh",
        refreshExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
      };
      saveShopkeeperSession(demoAuth);
      return demoAuth;
    }

    const res = await rawFetch<ShopkeeperAuthResponse>("/shopkeeper/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    saveShopkeeperSession(res);
    return res;
  },

  async logout() {
    const session = loadShopkeeperSession();
    if (isBackendApiEnabled() && session?.refreshToken) {
      await rawFetch("/shopkeeper/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      }).catch(() => undefined);
    }
    saveShopkeeperSession(null);
  },

  async getCurrentShop(): Promise<ShopkeeperShopProfile | null> {
    if (!isBackendApiEnabled()) {
      return readDemoState().shop;
    }
    try {
      return await authedFetch<ShopkeeperShopProfile>("/shopkeeper/shops/current");
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  },

  async createShop(input: {
    name: string;
    slug: string;
    addressLine: string;
    city: string;
    state: string;
    contactPhone?: string;
    counterCodeHint?: string;
  }): Promise<ShopkeeperShopProfile> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const created: ShopkeeperShopProfile = {
        id: "shop_demo",
        slug: input.slug,
        name: input.name,
        addressLine: input.addressLine,
        city: input.city,
        state: input.state,
        contactPhone: input.contactPhone ?? null,
        status: "INACTIVE",
        maxCopies: 100,
        counterCodeHint: input.counterCodeHint ?? "Main Counter",
        publicUrl: `${window.location.origin}/s/${input.slug}`,
        printer: null,
        pricingCount: 0,
      };
      state.shop = created;
      writeDemoState(state);
      return created;
    }

    return authedFetch<ShopkeeperShopProfile>("/shopkeeper/shops", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateShop(input: {
    name?: string;
    slug?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    contactPhone?: string;
    counterCodeHint?: string;
  }): Promise<ShopkeeperShopProfile> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      if (!state.shop) throw new Error("No shop configured");
      state.shop = {
        ...state.shop,
        ...input,
        publicUrl: `${window.location.origin}/s/${input.slug ?? state.shop.slug}`,
      };
      writeDemoState(state);
      return state.shop;
    }

    return authedFetch<ShopkeeperShopProfile>("/shopkeeper/shops/current", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  async updateShopStatus(status: "ACTIVE" | "INACTIVE" | "BUSY") {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      if (state.shop) {
        state.shop.status = status;
        writeDemoState(state);
      }
      return { status };
    }
    return authedFetch<{ shopId: string; slug: string; status: ShopStatus }>(
      "/shopkeeper/shops/current/status",
      { method: "PATCH", body: JSON.stringify({ status }) }
    );
  },

  async getPricing(): Promise<ShopkeeperPricingData> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      return (
        state.pricing ?? {
          shopId: "shop_demo",
          slug: state.shop?.slug ?? "rahul-xerox",
          maxCopies: 100,
          pricingVersion: 1,
          currency: "INR",
          rates: [{ paperSize: "A4", colorMode: "BW", pricePerPagePaise: 200, version: 1 }],
          capabilities: state.shop?.printer?.capabilities ?? null,
        }
      );
    }
    return authedFetch<ShopkeeperPricingData>("/shopkeeper/shops/current/pricing");
  },

  async updatePricing(input: {
    maxCopies: number;
    rates: Array<{ paperSize: PaperSize; colorMode: ColorMode; pricePerPagePaise: number }>;
  }): Promise<ShopkeeperPricingData> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const nextVer = (state.pricing?.pricingVersion ?? 0) + 1;
      state.pricing = {
        shopId: state.shop?.id ?? "shop_demo",
        slug: state.shop?.slug ?? "rahul-xerox",
        maxCopies: input.maxCopies,
        pricingVersion: nextVer,
        currency: "INR",
        rates: input.rates.map((r) => ({ ...r, version: nextVer })),
        capabilities: state.shop?.printer?.capabilities ?? null,
      };
      if (state.shop) state.shop.maxCopies = input.maxCopies;
      writeDemoState(state);
      return state.pricing;
    }

    return authedFetch<ShopkeeperPricingData>("/shopkeeper/shops/current/pricing", {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  async getPrinter(): Promise<{ shopId: string; printer: ShopkeeperPrinterInfo | null }> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      return { shopId: state.shop?.id ?? "shop_demo", printer: state.shop?.printer ?? null };
    }
    return authedFetch<{ shopId: string; printer: ShopkeeperPrinterInfo | null }>(
      "/shopkeeper/shops/current/printer"
    );
  },

  async upsertPrinter(input: {
    name: string;
    modelName?: string;
    capabilities: ShopkeeperPrinterInfo["capabilities"];
  }): Promise<ShopkeeperPrinterInfo> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const printer: ShopkeeperPrinterInfo = {
        id: "prt_demo",
        name: input.name,
        modelName: input.modelName ?? null,
        status: "ONLINE",
        setupStatus: "CONFIGURED",
        capabilities: input.capabilities,
      };
      if (state.shop) state.shop.printer = printer;
      if (state.pricing) state.pricing.capabilities = input.capabilities;
      writeDemoState(state);
      return printer;
    }

    return authedFetch<ShopkeeperPrinterInfo>("/shopkeeper/shops/current/printer", {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  async getQr(): Promise<ShopkeeperQrData> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const slug = state.shop?.slug ?? "rahul-xerox";
      const shopUrl = `${window.location.origin}/s/${slug}`;
      return {
        shopId: state.shop?.id ?? "shop_demo",
        slug,
        shopName: state.shop?.name ?? "Rahul Xerox & Printing",
        shopUrl,
        svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" fill="#fff"/><rect x="16" y="16" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="8"/><rect x="30" y="30" width="16" height="16" fill="#0F172A"/><rect x="120" y="16" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="8"/><rect x="134" y="30" width="16" height="16" fill="#0F172A"/><rect x="16" y="120" width="44" height="44" fill="none" stroke="#0F172A" stroke-width="8"/><rect x="30" y="134" width="16" height="16" fill="#0F172A"/><rect x="76" y="76" width="28" height="28" fill="#155EEF"/></svg>`,
        pngDataUrl: "",
      };
    }

    return authedFetch<ShopkeeperQrData>("/shopkeeper/shops/current/qr");
  },

  async listOrders(status?: string): Promise<ShopkeeperOrderSummary[]> {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      return state.orders
        .filter((o) => !status || o.status === status)
        .map((o) => ({
          orderId: o.orderId,
          orderCode: o.orderCode,
          status: o.status,
          paymentMethod: o.paymentMethod,
          amountPaise: o.amountPaise,
          currency: o.currency,
          documentName: o.document.fileName,
          pageCount: o.document.pageCount,
          copies: o.copies,
          printOptions: o.printOptions,
          paymentStatus: o.payment?.status ?? null,
          acknowledgedAt: o.acknowledgedAt,
          cancelledAt: o.cancelledAt,
          createdAt: o.createdAt,
        }));
    }

    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await authedFetch<{ orders: ShopkeeperOrderSummary[] }>(
      `/shopkeeper/orders${qs}`
    );
    return res.orders;
  },

  async getOrderDetail(orderId: string): Promise<ShopkeeperOrderDetail> {
    if (!isBackendApiEnabled()) {
      const found = readDemoState().orders.find(
        (o) => o.orderId === orderId || o.orderCode === orderId.toUpperCase()
      );
      if (!found) throw new ApiClientError(404, "ORDER_NOT_FOUND", "Order not found.");
      return found;
    }
    return authedFetch<ShopkeeperOrderDetail>(
      `/shopkeeper/orders/${encodeURIComponent(orderId)}`
    );
  },

  async acknowledgeOrder(orderId: string) {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const order = state.orders.find(
        (o) => o.orderId === orderId || o.orderCode === orderId.toUpperCase()
      );
      if (!order) throw new ApiClientError(404, "ORDER_NOT_FOUND", "Order not found.");
      if (order.paymentMethod === "ONLINE" && order.status === "AWAITING_PAYMENT") {
        throw new ApiClientError(
          409,
          "ONLINE_PAYMENT_NOT_VERIFIED",
          "Cannot acknowledge unpaid online order."
        );
      }
      order.acknowledgedAt = new Date().toISOString();
      if (order.paymentMethod === "COUNTER" && order.status === "PAYMENT_PENDING") {
        order.status = "PAID";
        if (order.payment) order.payment.status = "SUCCEEDED";
      }
      order.timeline.push({
        status: order.status,
        note: "Acknowledged by shopkeeper",
        actorType: "SHOPKEEPER",
        createdAt: new Date().toISOString(),
      });
      writeDemoState(state);
      return order;
    }

    return authedFetch(`/shopkeeper/orders/${encodeURIComponent(orderId)}/acknowledge`, {
      method: "POST",
    });
  },

  async cancelOrder(orderId: string, reason?: string) {
    if (!isBackendApiEnabled()) {
      const state = readDemoState();
      const order = state.orders.find(
        (o) => o.orderId === orderId || o.orderCode === orderId.toUpperCase()
      );
      if (!order) throw new ApiClientError(404, "ORDER_NOT_FOUND", "Order not found.");
      order.status = "CANCELLED";
      order.cancelledAt = new Date().toISOString();
      order.cancelReason = reason || "Cancelled by shopkeeper";
      order.timeline.push({
        status: "CANCELLED",
        note: order.cancelReason,
        actorType: "SHOPKEEPER",
        createdAt: new Date().toISOString(),
      });
      writeDemoState(state);
      return order;
    }

    return authedFetch(`/shopkeeper/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },

  async createAgentPairingCode(): Promise<{
    pairingCode: string;
    expiresAt: string;
    shopId: string;
    printerId: string;
  }> {
    if (!isBackendApiEnabled()) {
      return {
        pairingCode: "SP-DEMO-9421",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        shopId: "shop_1001",
        printerId: "prt_demo",
      };
    }
    return authedFetch("/shopkeeper/print-agents/pairing-code", {
      method: "POST",
    });
  },

  async listPrintAgents(): Promise<
    Array<{
      id: string;
      status: "ACTIVE" | "REVOKED";
      agentVersion: string;
      osInfo: string | null;
      selectedPrinterQueue: string | null;
      lastErrorCode: string | null;
      lastSeenAt: string | null;
      revokedAt: string | null;
    }>
  > {
    if (!isBackendApiEnabled()) {
      return [
        {
          id: "agt_demo_1",
          status: "ACTIVE",
          agentVersion: "1.0.0",
          osInfo: "Windows 11 Pro",
          selectedPrinterQueue: "Canon imageRUNNER 2625i USB",
          lastErrorCode: null,
          lastSeenAt: new Date().toISOString(),
          revokedAt: null,
        },
      ];
    }
    const res = await authedFetch<{
      agents: Array<{
        id: string;
        status: "ACTIVE" | "REVOKED";
        agentVersion: string;
        osInfo: string | null;
        selectedPrinterQueue: string | null;
        lastErrorCode: string | null;
        lastSeenAt: string | null;
        revokedAt: string | null;
      }>;
    }>("/shopkeeper/print-agents");
    return res.agents;
  },

  async revokePrintAgent(agentId: string): Promise<void> {
    if (!isBackendApiEnabled()) return;
    await authedFetch(`/shopkeeper/print-agents/${encodeURIComponent(agentId)}/revoke`, {
      method: "POST",
    });
  },
};
