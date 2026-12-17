"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FlaskConical,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { formatCurrency } from "@/lib/utils";
import { useCustomerStore } from "@/stores/customer-store";

export function PaymentResultView() {
  const lastPaymentResult = useCustomerStore((s) => s.lastPaymentResult);
  const shopSlug = useCustomerStore((s) => s.shopSlug);
  const [copied, setCopied] = useState(false);

  if (!lastPaymentResult) {
    return (
      <PageShell title="Payment Result" backHref="/checkout">
        <Card className="mt-4 text-center space-y-4" padding="lg">
          <h2 className="text-lg font-bold text-[#0F172A]">
            No recent payment attempt
          </h2>
          <p className="text-sm text-slate-600">
            Complete the review &amp; pay step to see your order &amp; payment
            status.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/checkout">
              <Button variant="primary" fullWidth>
                Return to Checkout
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

  const isSuccess =
    lastPaymentResult.outcome === "SUCCESS" && Boolean(lastPaymentResult.orderId);
  const displayOrderRef =
    lastPaymentResult.orderCode ?? lastPaymentResult.orderId;
  const isBackendMode = Boolean(lastPaymentResult.backendMode);

  const handleCopyOrderId = async () => {
    if (!displayOrderRef) return;
    try {
      await navigator.clipboard.writeText(displayOrderRef);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <PageShell
      title="Payment Result"
      backHref={isSuccess ? undefined : "/checkout"}
      backLabel="Back to checkout"
    >
      <FlowStepper currentStep={isSuccess ? 5 : 4} />

      <div className="space-y-4">
        {!isBackendMode || lastPaymentResult.isDevelopmentStub ? (
          <Alert
            tone="warning"
            title={
              isBackendMode
                ? "Development Payment Stub Active"
                : "Phase 1 Demonstration Result"
            }
            icon={<FlaskConical className="h-4 w-4 text-[#F97316]" />}
          >
            {isBackendMode
              ? `Payment intent (${lastPaymentResult.providerReference}) was created via DEV_STUB. Order remains AWAITING_PAYMENT until a verified provider webhook confirms payment.`
              : "This result is simulated using mock frontend state. No real payment was processed."}
          </Alert>
        ) : null}

        {isSuccess && lastPaymentResult.orderId && displayOrderRef ? (
          <Card padding="lg" className="text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              {isBackendMode &&
              lastPaymentResult.paymentMethod === "ONLINE" ? (
                <Clock className="h-8 w-8 text-[#155EEF]" />
              ) : (
                <CheckCircle2 className="h-9 w-9" />
              )}
            </div>

            <div className="space-y-1">
              <Badge tone={isBackendMode ? "info" : "success"}>
                {isBackendMode
                  ? lastPaymentResult.paymentMethod === "ONLINE"
                    ? "Awaiting Verified Payment"
                    : "Counter Payment Pending"
                  : "Mock Success"}
              </Badge>
              <h2 className="pt-1 text-xl font-bold text-[#0F172A]">
                {isBackendMode
                  ? lastPaymentResult.paymentMethod === "ONLINE"
                    ? "Order Created — Payment Pending"
                    : "Counter Order Created"
                  : lastPaymentResult.paymentMethod === "ONLINE"
                    ? "Mock Payment Verified"
                    : "Mock Counter Order Placed"}
              </h2>
              <p className="text-sm text-slate-600">
                {isBackendMode
                  ? lastPaymentResult.paymentMethod === "ONLINE"
                    ? `Order created for ${formatCurrency(
                        lastPaymentResult.amount
                      )}. Status becomes PAID once the signed payment webhook arrives.`
                    : `Order created. Pay ${formatCurrency(
                        lastPaymentResult.amount
                      )} at the counter when collecting prints.`
                  : lastPaymentResult.paymentMethod === "ONLINE"
                    ? `Simulated payment of ${formatCurrency(
                        lastPaymentResult.amount
                      )} succeeded.`
                    : `Please pay ${formatCurrency(
                        lastPaymentResult.amount
                      )} at the shop counter when collecting your prints.`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Order Reference {isBackendMode ? "" : "(Demo)"}
              </p>
              <div className="mt-1 flex items-center justify-center gap-2">
                <span className="text-2xl font-bold tracking-wide text-[#0F172A] tabular-nums">
                  {displayOrderRef}
                </span>
                <button
                  type="button"
                  onClick={handleCopyOrderId}
                  aria-label="Copy order ID"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#155EEF]"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {lastPaymentResult.timestampLabel}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <Link href={`/order/${displayOrderRef}`} className="block">
                <Button variant="primary" size="lg" fullWidth>
                  Track Order Status
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link
                href={shopSlug ? `/s/${shopSlug}` : "/"}
                className="block"
              >
                <Button variant="outline" size="md" fullWidth>
                  Start Another Print
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card padding="lg" className="text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600 border border-red-200">
              <XCircle className="h-9 w-9" />
            </div>

            <div className="space-y-1.5">
              <Badge tone="danger">Mock Failure</Badge>
              <h2 className="pt-1 text-xl font-bold text-[#0F172A]">
                Mock Payment Failed
              </h2>
              <p className="text-sm text-slate-600">
                {lastPaymentResult.failureReason ??
                  "Simulated payment failure. Please try again or choose Pay at Counter."}
              </p>
            </div>

            <div className="rounded-xl border border-dashed border-red-200 bg-red-50/50 p-3 text-xs text-red-900">
              No mock order ID was created because the payment simulation did
              not succeed.
            </div>

            <div className="space-y-2.5 pt-1">
              <Link href="/checkout" className="block">
                <Button variant="primary" size="lg" fullWidth>
                  <RotateCcw className="h-4 w-4" />
                  Retry Checkout
                </Button>
              </Link>
              <Link
                href={shopSlug ? `/s/${shopSlug}` : "/"}
                className="block"
              >
                <Button variant="outline" size="md" fullWidth>
                  Return to Shop Page
                </Button>
              </Link>
            </div>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
