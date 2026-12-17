"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FlaskConical,
  Lock,
  Printer,
  RefreshCw,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { OrderTimeline } from "@/components/order/OrderTimeline";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import {
  apiClient,
  isBackendApiEnabled,
  type ApiOrderDetailsResponse,
} from "@/lib/api-client";
import { formatCurrency } from "@/lib/utils";
import { orderService } from "@/services/order.service";
import { getOrderAccessToken } from "@/stores/customer-store";
import type { MockOrder, OrderStatus, OrderTimelineStep } from "@/types/order";

interface OrderTrackingViewProps {
  orderId: string;
}

export function OrderTrackingView({ orderId }: OrderTrackingViewProps) {
  const backendEnabled = isBackendApiEnabled();

  const [mockOrder, setMockOrder] = useState<MockOrder | null | undefined>(
    undefined
  );
  const [apiOrder, setApiOrder] = useState<ApiOrderDetailsResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!backendEnabled) {
      setMockOrder(orderService.getOrderById(orderId));
      return;
    }

    const token = getOrderAccessToken(orderId);
    if (!token) {
      setApiError(
        "Order access credential is missing in this browser session. Open your order directly after checkout to track it securely."
      );
      setApiOrder(null);
      return;
    }

    try {
      setApiError(null);
      const data = await apiClient.getOrderDetails(orderId, token);
      setApiOrder(data);
    } catch (err: unknown) {
      setApiError(
        err instanceof Error ? err.message : "Failed to load order status."
      );
      setApiOrder(null);
    }
  }, [backendEnabled, orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadOrder();
    setIsRefreshing(false);
  };

  const handleCopyOrderId = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Phase 2 Backend Order View
  if (backendEnabled) {
    if (apiError) {
      return (
        <PageShell title="Order Status" backHref="/">
          <Card className="mt-4 text-center space-y-4" padding="lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Order Access Required
              </h2>
              <p className="text-sm text-slate-600">{apiError}</p>
            </div>
            <Link href="/" className="block">
              <Button variant="primary" fullWidth>
                Return to Shop Directory
              </Button>
            </Link>
          </Card>
        </PageShell>
      );
    }

    if (!apiOrder) {
      return (
        <PageShell title="Order Status" backHref="/">
          <Card className="mt-4 py-12 text-center">
            <p className="text-sm text-slate-500">Loading order status...</p>
          </Card>
        </PageShell>
      );
    }

    const timelineSteps: OrderTimelineStep[] = apiOrder.timeline.map(
      (ev, index) => ({
        key: `${ev.status}-${index}`,
        label: ev.status.replaceAll("_", " "),
        description: ev.note ?? "",
        timestampLabel: new Date(ev.createdAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        state:
          ev.status === "CANCELLED" || ev.status === "EXPIRED"
            ? "error"
            : index === apiOrder.timeline.length - 1 &&
                apiOrder.status !== "PAID"
              ? "current"
              : "completed",
      })
    );

    const isPaid = apiOrder.status === "PAID";

    return (
      <PageShell
        title="Order Status"
        backHref={`/s/${apiOrder.shop.slug}`}
        backLabel="Back to shop page"
        stickyFooter={
          <Button
            variant="outline"
            size="lg"
            fullWidth
            disabled={isRefreshing}
            onClick={handleRefresh}
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing ? "Refreshing..." : "Refresh Status"}
          </Button>
        }
      >
        <FlowStepper currentStep={5} />

        <div className="space-y-4">
          <Card padding="lg" className="text-center space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-slate-200 bg-[#EFF4FF]">
              {isPaid ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              ) : (
                <Clock className="h-8 w-8 text-[#155EEF]" />
              )}
            </div>
            <div className="space-y-1">
              <Badge tone={isPaid ? "success" : "info"}>
                {apiOrder.status.replaceAll("_", " ")}
              </Badge>
              <h2 className="pt-1 text-xl font-bold text-[#0F172A]">
                {isPaid
                  ? "Payment Verified"
                  : apiOrder.paymentMethod === "COUNTER"
                    ? "Pay at Shop Counter"
                    : "Awaiting Payment Verification"}
              </h2>
              <p className="text-sm text-slate-600">
                {apiOrder.shop.name} • {apiOrder.shop.counterCodeHint}
              </p>
            </div>
          </Card>

          <Card padding="md">
            <OrderTimeline steps={timelineSteps} />
          </Card>

          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Order Code</p>
                <p className="text-lg font-bold tracking-wide text-[#0F172A] tabular-nums">
                  {apiOrder.orderCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyOrderId(apiOrder.orderCode)}
                aria-label="Copy order code"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#155EEF]"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-slate-500">Document</dt>
              <dd className="truncate text-right font-semibold text-[#0F172A]">
                {apiOrder.document.fileName}
              </dd>
              <dt className="text-slate-500">Configuration</dt>
              <dd className="text-right font-medium text-[#0F172A]">
                {apiOrder.document.pageCount}p × {apiOrder.copies} •{" "}
                {apiOrder.printOptions.paperSize} •{" "}
                {apiOrder.printOptions.colorMode === "BW" ? "B&W" : "Color"}
              </dd>
              <dt className="text-slate-500">Authoritative Total</dt>
              <dd className="text-right font-bold text-[#155EEF] tabular-nums">
                {formatCurrency(apiOrder.amountPaise / 100)}
              </dd>
            </dl>
          </Card>
        </div>
      </PageShell>
    );
  }

  // Phase 1 Standalone Mock Order View
  const handleStatusChange = (nextStatus: OrderStatus) => {
    const updated = orderService.updateOrderStatus(orderId, nextStatus);
    if (updated) {
      setMockOrder(updated);
    }
  };

  if (mockOrder === undefined) {
    return (
      <PageShell title="Order Status" backHref="/">
        <Card className="mt-4 py-12 text-center">
          <p className="text-sm text-slate-500">Loading mock order status...</p>
        </Card>
      </PageShell>
    );
  }

  if (mockOrder === null) {
    return (
      <PageShell title="Order Status" backHref="/">
        <Card className="mt-4 text-center space-y-4" padding="lg">
          <h2 className="text-lg font-bold text-[#0F172A]">
            Mock Order Not Found
          </h2>
          <p className="text-sm text-slate-600">
            No mock order matched ID{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">
              {orderId}
            </code>
            .
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/order/SPT12874">
              <Button variant="primary" fullWidth>
                Open Sample Order (SPT12874)
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline" fullWidth>
                Demo Home
              </Button>
            </Link>
          </div>
        </Card>
      </PageShell>
    );
  }

  const timeline = orderService.buildTimeline(mockOrder);
  const nextStatus = orderService.getNextDemoStatus(mockOrder);

  const statusHeadingMap: Record<
    OrderStatus,
    { title: string; badge: string; tone: "info" | "success" | "warning" | "danger" }
  > = {
    ORDER_PLACED: {
      title: "Order Received",
      badge: "Queued",
      tone: "info",
    },
    PAYMENT_VERIFIED: {
      title: "Payment Verified",
      badge: "Ready to Print",
      tone: "info",
    },
    COUNTER_PAYMENT_PENDING: {
      title: "Pay at Shop Counter",
      badge: "Counter Payment Pending",
      tone: "warning",
    },
    PRINTING: {
      title: "Printing in Progress",
      badge: "Printing",
      tone: "info",
    },
    READY_FOR_COLLECTION: {
      title: "Ready for Collection",
      badge: "Completed",
      tone: "success",
    },
    FAILED_ASSISTANCE_REQUIRED: {
      title: "Assistance Required",
      badge: "Print Interrupted",
      tone: "danger",
    },
  };

  const heading = statusHeadingMap[mockOrder.status];

  return (
    <PageShell
      title="Order Status"
      backHref={`/s/${mockOrder.shopSlug}`}
      backLabel="Back to shop page"
      stickyFooter={
        <Button
          variant="outline"
          size="lg"
          fullWidth
          disabled={isRefreshing}
          onClick={handleRefresh}
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
          />
          {isRefreshing ? "Refreshing..." : "Refresh Status"}
        </Button>
      }
    >
      <FlowStepper currentStep={5} />

      <div className="space-y-4">
        <Alert
          tone="warning"
          title="Phase 1 Mock Order Tracking"
          icon={<FlaskConical className="h-4 w-4 text-[#F97316]" />}
        >
          This timeline is a frontend demonstration using mock status data. No
          live printer is connected.
        </Alert>

        <Card padding="lg" className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-slate-200 bg-[#EFF4FF]">
            {mockOrder.status === "READY_FOR_COLLECTION" ? (
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            ) : mockOrder.status === "FAILED_ASSISTANCE_REQUIRED" ? (
              <AlertTriangle className="h-8 w-8 text-red-600" />
            ) : mockOrder.status === "COUNTER_PAYMENT_PENDING" ? (
              <Clock className="h-8 w-8 text-amber-600" />
            ) : (
              <Printer className="h-8 w-8 text-[#155EEF]" />
            )}
          </div>

          <div className="space-y-1">
            <Badge tone={heading.tone}>{heading.badge} • Demo</Badge>
            <h2 className="pt-1 text-xl font-bold text-[#0F172A]">
              {heading.title}
            </h2>
            <p className="text-sm text-slate-600">
              {mockOrder.collectionInstruction}
            </p>
          </div>
        </Card>

        {mockOrder.status === "FAILED_ASSISTANCE_REQUIRED" ? (
          <Alert
            tone="danger"
            title="Shop Counter Assistance Needed"
            icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
          >
            {mockOrder.assistanceMessage ??
              "A simulated print error occurred. Show your Order ID at the shop counter for immediate assistance."}
          </Alert>
        ) : null}

        <Card padding="md">
          <OrderTimeline steps={timeline} />
        </Card>

        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Order ID (Mock)
              </p>
              <p className="text-lg font-bold tracking-wide text-[#0F172A] tabular-nums">
                {mockOrder.orderId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyOrderId(mockOrder.orderId)}
              aria-label="Copy order ID"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#155EEF]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-slate-500">Shop</dt>
            <dd className="text-right font-semibold text-[#0F172A]">
              {mockOrder.shopName}
            </dd>
            <dt className="text-slate-500">Document</dt>
            <dd className="truncate text-right font-semibold text-[#0F172A]">
              {mockOrder.documentName}
            </dd>
            <dt className="text-slate-500">Configuration</dt>
            <dd className="text-right font-medium text-[#0F172A]">
              {mockOrder.pageCount}p × {mockOrder.printOptions.copies} •{" "}
              {mockOrder.printOptions.paperSize} •{" "}
              {mockOrder.printOptions.colorMode === "BW" ? "B&W" : "Color"} •{" "}
              {mockOrder.printOptions.duplex ? "Duplex" : "Single"}
            </dd>
            <dt className="text-slate-500">Estimated Total</dt>
            <dd className="text-right font-bold text-[#155EEF] tabular-nums">
              {formatCurrency(mockOrder.estimatedTotal)}
            </dd>
          </dl>
        </Card>

        <Card padding="sm" className="border-slate-200 bg-slate-50 space-y-2.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            Prototype Demo Status Controls
          </p>
          <div className="flex flex-wrap gap-2">
            {nextStatus ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleStatusChange(nextStatus)}
              >
                Advance to {nextStatus.replaceAll("_", " ")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleStatusChange("PRINTING")}
            >
              Set Printing
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleStatusChange("READY_FOR_COLLECTION")}
            >
              Set Ready
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => handleStatusChange("FAILED_ASSISTANCE_REQUIRED")}
            >
              Simulate Issue / Assistance
            </Button>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
