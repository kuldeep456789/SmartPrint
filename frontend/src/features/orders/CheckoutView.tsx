"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CreditCard,
  FlaskConical,
  Loader2,
  ShieldCheck,
  Smartphone,
  Upload,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { apiClient, isBackendApiEnabled } from "@/lib/api-client";
import { cn, formatCurrency, formatTimeLabel } from "@/lib/utils";
import { orderService } from "@/services/order.service";
import { pricingService } from "@/services/pricing.service";
import { getShopBySlug } from "@/services/shop.service";
import {
  saveOrderAccessToken,
  useCustomerStore,
} from "@/stores/customer-store";
import type { MockPaymentOutcome } from "@/types/order";

export function CheckoutView() {
  const router = useRouter();
  const shopSlug = useCustomerStore((s) => s.shopSlug);
  const activeShop = useCustomerStore((s) => s.activeShop);
  const sessionToken = useCustomerStore((s) => s.sessionToken);
  const uploadId = useCustomerStore((s) => s.uploadId);
  const serverQuote = useCustomerStore((s) => s.serverQuote);
  const selectedDocument = useCustomerStore((s) => s.document);
  const printOptions = useCustomerStore((s) => s.printOptions);
  const paymentMethod = useCustomerStore((s) => s.paymentMethod) ?? "ONLINE";
  const setPaymentMethod = useCustomerStore((s) => s.setPaymentMethod);
  const setLastPaymentResult = useCustomerStore((s) => s.setLastPaymentResult);

  const [demoOutcome, setDemoOutcome] =
    useState<MockPaymentOutcome>("SUCCESS");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const backendEnabled = isBackendApiEnabled();
  const idempotencyKey = useMemo(
    () =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `idem_${Date.now()}`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uploadId, serverQuote?.quoteId, paymentMethod]
  );

  const shop = activeShop ?? (shopSlug ? getShopBySlug(shopSlug) : null);

  if (!shop || !selectedDocument.file || selectedDocument.pageCount < 1) {
    return (
      <PageShell title="Review & Pay" backHref={shop ? "/upload" : "/"}>
        <Card className="mt-4 text-center space-y-4" padding="lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF4FF] text-[#155EEF]">
            <Upload className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0F172A]">
              No order ready for review
            </h2>
            <p className="text-sm text-slate-600">
              Please select a shop and PDF document before proceeding to checkout.
            </p>
          </div>
          <Link href={shop ? "/upload" : "/s/rahul-xerox"} className="block">
            <Button variant="primary" fullWidth>
              {shop ? "Select PDF Document" : "Open Demo Shop"}
            </Button>
          </Link>
        </Card>
      </PageShell>
    );
  }

  const estimate = pricingService.getEstimate(
    shop,
    selectedDocument.pageCount,
    printOptions
  );
  const authoritativeTotal =
    backendEnabled && serverQuote
      ? serverQuote.totalAmountPaise / 100
      : estimate.estimatedTotal;
  const authoritativeUnitPrice =
    backendEnabled && serverQuote
      ? serverQuote.unitPricePaise / 100
      : estimate.unitPricePerPage;

  const handleCheckout = async () => {
    if (isSubmitting) return;
    setCheckoutError(null);
    setIsSubmitting(true);

    if (backendEnabled) {
      if (!sessionToken || !uploadId || !serverQuote) {
        setIsSubmitting(false);
        setCheckoutError(
          "Your server upload or quote expired. Please reconfirm print options."
        );
        return;
      }

      try {
        const order = await apiClient.createOrder(
          sessionToken,
          {
            uploadId,
            quoteId: serverQuote.quoteId,
            paymentMethod,
          },
          idempotencyKey
        );

        if (order.orderAccessToken) {
          saveOrderAccessToken(
            order.orderId,
            order.orderCode,
            order.orderAccessToken
          );
        }

        let providerName: string | undefined;
        let providerReference: string | undefined;
        let isDevelopmentStub: boolean | undefined;

        if (paymentMethod === "ONLINE" && order.orderAccessToken) {
          const intent = await apiClient.createPaymentIntent(
            order.orderId,
            order.orderAccessToken,
            `pay_${idempotencyKey}`
          );
          providerName = intent.provider;
          providerReference = intent.providerReference;
          isDevelopmentStub = intent.isDevelopmentStub;
        }

        setLastPaymentResult({
          outcome: "SUCCESS",
          paymentMethod,
          orderId: order.orderId,
          orderCode: order.orderCode,
          amount: order.amountPaise / 100,
          timestampLabel: formatTimeLabel(),
          backendMode: true,
          providerName,
          providerReference,
          isDevelopmentStub,
        });
        router.push("/payment-result");
      } catch (err: unknown) {
        setIsSubmitting(false);
        setCheckoutError(
          err instanceof Error ? err.message : "Order creation failed."
        );
      }
      return;
    }

    // Phase 1 standalone mock checkout
    await new Promise((resolve) => setTimeout(resolve, 450));

    if (demoOutcome === "FAILURE") {
      setLastPaymentResult({
        outcome: "FAILURE",
        paymentMethod,
        orderId: null,
        amount: estimate.estimatedTotal,
        failureReason:
          paymentMethod === "ONLINE"
            ? "Simulated UPI / payment gateway timeout. No funds were debited."
            : "Simulated counter order validation failure.",
        timestampLabel: formatTimeLabel(),
      });
      router.push("/payment-result");
      return;
    }

    const order = orderService.createMockOrder({
      shop,
      documentName: selectedDocument.fileName ?? "Document.pdf",
      pageCount: selectedDocument.pageCount,
      printOptions,
      estimatedTotal: estimate.estimatedTotal,
      paymentMethod,
    });

    setLastPaymentResult({
      outcome: "SUCCESS",
      paymentMethod,
      orderId: order.orderId,
      amount: estimate.estimatedTotal,
      timestampLabel: order.createdAtLabel,
    });

    router.push("/payment-result");
  };

  const summaryRows = [
    { label: "Shop", value: shop.name },
    { label: "Document", value: selectedDocument.fileName ?? "Document.pdf" },
    { label: "Pages", value: `${selectedDocument.pageCount}` },
    { label: "Copies", value: `${printOptions.copies}` },
    {
      label: "Print Type",
      value: printOptions.colorMode === "BW" ? "Black & White" : "Color",
    },
    { label: "Paper Size", value: printOptions.paperSize },
    {
      label: "Print Mode",
      value: printOptions.duplex ? "Double-sided" : "Single-sided",
    },
    {
      label: "Rate Breakdown",
      value: `${selectedDocument.pageCount} × ${printOptions.copies} × ${formatCurrency(
        authoritativeUnitPrice
      )}`,
    },
  ];

  return (
    <PageShell
      title="Review & Pay"
      backHref="/print-options"
      backLabel="Back to print options"
      stickyFooter={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={isSubmitting}
          onClick={handleCheckout}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              {backendEnabled ? "Creating Order..." : "Processing Mock Checkout..."}
            </>
          ) : paymentMethod === "ONLINE" ? (
            <>
              <ShieldCheck className="h-5 w-5" />
              Pay {formatCurrency(authoritativeTotal)}{" "}
              {backendEnabled ? "" : "(Demo)"}
            </>
          ) : (
            <>
              <Banknote className="h-5 w-5" />
              Confirm Counter Order — {formatCurrency(authoritativeTotal)}{" "}
              {backendEnabled ? "" : "(Demo)"}
            </>
          )}
        </Button>
      }
    >
      <FlowStepper currentStep={4} />

      <div className="space-y-4">
        {checkoutError ? (
          <Alert tone="danger" title="Checkout Error">
            {checkoutError}
          </Alert>
        ) : null}

        <Card padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Order Summary
            </h2>
            <Link
              href="/print-options"
              className="text-xs font-semibold text-[#155EEF] hover:underline"
            >
              Edit Options
            </Link>
          </div>

          <dl className="divide-y divide-slate-100 px-4">
            {summaryRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-4 py-2.5 text-sm"
              >
                <dt className="text-slate-500">{row.label}</dt>
                <dd className="truncate font-semibold text-[#0F172A] text-right">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-4 py-3.5">
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                Total Amount{" "}
                <span className="font-normal text-slate-500">
                  ({backendEnabled ? "Authoritative Quote" : "Estimate"})
                </span>
              </p>
              <p className="text-[11px] text-slate-500">
                {backendEnabled
                  ? "Calculated server-side in integer paise"
                  : "Backend pricing will be authoritative in production"}
              </p>
            </div>
            <span className="text-xl font-bold text-[#155EEF] tabular-nums">
              {formatCurrency(authoritativeTotal)}
            </span>
          </div>
        </Card>

        <Card padding="md" className="space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Choose Payment Method
          </h2>

          <div
            role="radiogroup"
            aria-label="Payment Method"
            className="space-y-2.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={paymentMethod === "ONLINE"}
              onClick={() => setPaymentMethod("ONLINE")}
              className={cn(
                "w-full rounded-xl border p-3.5 text-left transition-all",
                paymentMethod === "ONLINE"
                  ? "border-[#155EEF] bg-[#EFF4FF]/60 ring-1 ring-[#155EEF]"
                  : "border-slate-200 bg-white hover:border-slate-300"
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                    paymentMethod === "ONLINE"
                      ? "border-[#155EEF]"
                      : "border-slate-300"
                  )}
                >
                  {paymentMethod === "ONLINE" ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#155EEF]" />
                  ) : null}
                </span>
                <div className="flex-1 space-y-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Pay Online{" "}
                      <span className="font-normal text-slate-500">
                        (UPI, Card, Wallet)
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {backendEnabled
                        ? "Confirmed only after verified provider webhook"
                        : "Instant mock verification before printing"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      <Smartphone className="h-3 w-3 text-[#155EEF]" />
                      UPI
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      <CreditCard className="h-3 w-3 text-slate-600" />
                      Cards
                    </span>
                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Wallets
                    </span>
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={paymentMethod === "COUNTER"}
              onClick={() => setPaymentMethod("COUNTER")}
              className={cn(
                "w-full rounded-xl border p-3.5 text-left transition-all",
                paymentMethod === "COUNTER"
                  ? "border-[#155EEF] bg-[#EFF4FF]/60 ring-1 ring-[#155EEF]"
                  : "border-slate-200 bg-white hover:border-slate-300"
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                    paymentMethod === "COUNTER"
                      ? "border-[#155EEF]"
                      : "border-slate-300"
                  )}
                >
                  {paymentMethod === "COUNTER" ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#155EEF]" />
                  ) : null}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Pay at Counter
                  </p>
                  <p className="text-xs text-slate-500">
                    Pay cash or UPI at the shop when you collect your prints
                  </p>
                </div>
              </div>
            </button>
          </div>
        </Card>

        {!backendEnabled ? (
          <Card
            padding="sm"
            className="border-amber-200 bg-amber-50/70 space-y-2"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              <FlaskConical className="h-3.5 w-3.5 text-[#F97316]" />
              Phase 1 Prototype Simulation Control
            </div>
            <p className="text-xs text-amber-800">
              No real payment gateway is connected. Choose which mock outcome to
              demonstrate on the result screen:
            </p>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setDemoOutcome("SUCCESS")}
                className={cn(
                  "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                  demoOutcome === "SUCCESS"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-amber-200 bg-white text-slate-700 hover:bg-amber-100/50"
                )}
              >
                Simulate Success
              </button>
              <button
                type="button"
                onClick={() => setDemoOutcome("FAILURE")}
                className={cn(
                  "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                  demoOutcome === "FAILURE"
                    ? "border-red-600 bg-red-600 text-white"
                    : "border-amber-200 bg-white text-slate-700 hover:bg-amber-100/50"
                )}
              >
                Simulate Failure
              </button>
            </div>
          </Card>
        ) : null}
      </div>
    </PageShell>
  );
}
