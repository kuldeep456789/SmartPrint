"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileText,
  Layers,
  Loader2,
  Minus,
  Palette,
  Plus,
  Printer,
  Upload,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { OptionSelectorCard } from "@/components/printing/OptionSelectorCard";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { apiClient, isBackendApiEnabled } from "@/lib/api-client";
import { formatCurrency } from "@/lib/utils";
import { validatePrintOptionsAgainstShop } from "@/lib/validation";
import { PRICING_LIMITS } from "@/mocks/pricing";
import { pricingService } from "@/services/pricing.service";
import { getShopBySlug } from "@/services/shop.service";
import { useCustomerStore } from "@/stores/customer-store";
import type { PaperSize } from "@/types/shop";

export function PrintOptionsView() {
  const router = useRouter();
  const shopSlug = useCustomerStore((s) => s.shopSlug);
  const activeShop = useCustomerStore((s) => s.activeShop);
  const sessionToken = useCustomerStore((s) => s.sessionToken);
  const uploadId = useCustomerStore((s) => s.uploadId);
  const selectedDocument = useCustomerStore((s) => s.document);
  const printOptions = useCustomerStore((s) => s.printOptions);
  const serverQuote = useCustomerStore((s) => s.serverQuote);
  const setPrintOptions = useCustomerStore((s) => s.setPrintOptions);
  const setServerQuote = useCustomerStore((s) => s.setServerQuote);

  const shop = activeShop ?? (shopSlug ? getShopBySlug(shopSlug) : null);
  const backendEnabled = isBackendApiEnabled();

  const [isQuoting, setIsQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!shop) return;
    const normalized = pricingService.normalizeForShop(shop, printOptions);
    if (
      normalized.colorMode !== printOptions.colorMode ||
      normalized.paperSize !== printOptions.paperSize ||
      normalized.duplex !== printOptions.duplex ||
      normalized.copies !== printOptions.copies
    ) {
      setPrintOptions(normalized);
    }
  }, [shop, printOptions, setPrintOptions]);

  // Fetch authoritative server quote when connected to Phase 2 backend
  useEffect(() => {
    if (!backendEnabled || !shop || !sessionToken || !uploadId) return;
    const validation = validatePrintOptionsAgainstShop(printOptions, shop);
    if (!validation.valid) return;

    let cancelled = false;
    setQuoteError(null);
    setIsQuoting(true);

    const timer = setTimeout(async () => {
      try {
        const quote = await apiClient.createServerQuote(
          sessionToken,
          uploadId,
          printOptions
        );
        if (!cancelled) {
          setServerQuote(quote);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setQuoteError(
            err instanceof Error
              ? err.message
              : "Could not calculate server quote."
          );
        }
      } finally {
        if (!cancelled) {
          setIsQuoting(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [backendEnabled, shop, sessionToken, uploadId, printOptions, setServerQuote]);

  if (!shop || !selectedDocument.file || selectedDocument.pageCount < 1) {
    return (
      <PageShell title="Print Options" backHref={shop ? "/upload" : "/"}>
        <Card className="mt-4 text-center space-y-4" padding="lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF4FF] text-[#155EEF]">
            <Upload className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0F172A]">
              {shop ? "Select a PDF document first" : "No active print session"}
            </h2>
            <p className="text-sm text-slate-600">
              {shop
                ? "Please upload your PDF file so we can count pages and calculate your print estimate."
                : "Please open a shop QR page and select a PDF document to configure print options."}
            </p>
          </div>
          <Link href={shop ? "/upload" : "/s/rahul-xerox"} className="block">
            <Button variant="primary" fullWidth>
              {shop ? "Go to PDF Upload" : "Open Demo Shop"}
            </Button>
          </Link>
        </Card>
      </PageShell>
    );
  }

  const localEstimate = pricingService.getEstimate(
    shop,
    selectedDocument.pageCount,
    printOptions
  );
  const displayTotal =
    backendEnabled && serverQuote
      ? serverQuote.totalAmountPaise / 100
      : localEstimate.estimatedTotal;
  const displayUnitPrice =
    backendEnabled && serverQuote
      ? serverQuote.unitPricePaise / 100
      : localEstimate.unitPricePerPage;

  const validation = validatePrintOptionsAgainstShop(printOptions, shop);
  const allPaperSizes: PaperSize[] = ["A4", "A3"];

  const canContinue =
    validation.valid &&
    (!backendEnabled || (Boolean(serverQuote) && !isQuoting && !quoteError));

  const updateCopies = (nextValue: number) => {
    const clamped = Math.min(
      PRICING_LIMITS.MAX_COPIES,
      Math.max(PRICING_LIMITS.MIN_COPIES, Math.floor(nextValue || 1))
    );
    setPrintOptions({ copies: clamped });
  };

  return (
    <PageShell
      title="Print Options"
      backHref="/upload"
      backLabel="Back to document upload"
      stickyFooter={
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">
                {backendEnabled ? "Server Quote" : "Estimated Total"}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {backendEnabled ? "Authoritative" : "Demo"}
              </span>
            </div>
            <span className="flex items-center gap-1.5 text-lg font-bold text-[#155EEF] tabular-nums">
              {isQuoting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              {formatCurrency(displayTotal)}
            </span>
          </div>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!canContinue}
            onClick={() => router.push("/checkout")}
          >
            Review Order
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      }
    >
      <FlowStepper currentStep={3} />

      <div className="space-y-4">
        <Card padding="sm" className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 border border-red-100">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0F172A]">
                {selectedDocument.fileName}
              </p>
              <p className="text-xs text-slate-500">
                {selectedDocument.pageCount}{" "}
                {selectedDocument.pageCount === 1 ? "page" : "pages"} •{" "}
                {shop.name}
              </p>
            </div>
          </div>
          <Link
            href="/upload"
            className="shrink-0 text-xs font-semibold text-[#155EEF] hover:underline"
          >
            Change
          </Link>
        </Card>

        {!validation.valid && validation.error ? (
          <Alert tone="danger" title="Invalid print configuration">
            {validation.error}
          </Alert>
        ) : null}

        {quoteError ? (
          <Alert tone="danger" title="Server Quote Error">
            {quoteError}
          </Alert>
        ) : null}

        <Card padding="md" className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[#0F172A]">
              Print Type
            </legend>
            <div
              role="radiogroup"
              aria-label="Print Type"
              className="grid grid-cols-2 gap-2.5"
            >
              <OptionSelectorCard
                selected={printOptions.colorMode === "BW"}
                disabled={!shop.services.bw}
                title="Black & White"
                subtitle={
                  shop.services.bw
                    ? `${formatCurrency(shop.pricing[printOptions.paperSize].BW)}/page`
                    : "Unavailable"
                }
                icon={<Printer className="h-4 w-4 text-slate-700" />}
                onClick={() => setPrintOptions({ colorMode: "BW" })}
              />
              <OptionSelectorCard
                selected={printOptions.colorMode === "COLOR"}
                disabled={!shop.services.color}
                title="Color"
                subtitle={
                  shop.services.color
                    ? `${formatCurrency(shop.pricing[printOptions.paperSize].COLOR)}/page`
                    : "Not supported"
                }
                icon={<Palette className="h-4 w-4 text-[#F97316]" />}
                onClick={() => setPrintOptions({ colorMode: "COLOR" })}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[#0F172A]">
              Paper Size
            </legend>
            <div
              role="radiogroup"
              aria-label="Paper Size"
              className="grid grid-cols-2 gap-2.5"
            >
              {allPaperSizes.map((size) => {
                const supported = shop.services.paperSizes.includes(size);
                const rate = shop.pricing[size][printOptions.colorMode];
                return (
                  <OptionSelectorCard
                    key={size}
                    selected={printOptions.paperSize === size}
                    disabled={!supported}
                    title={size}
                    subtitle={
                      supported ? `${formatCurrency(rate)}/page` : "Unavailable"
                    }
                    onClick={() => setPrintOptions({ paperSize: size })}
                  />
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="copies-input"
                className="text-sm font-semibold text-[#0F172A]"
              >
                Copies
              </label>
              <span className="text-xs text-slate-500">
                {PRICING_LIMITS.MIN_COPIES}–{PRICING_LIMITS.MAX_COPIES} copies
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-1.5">
              <button
                type="button"
                aria-label="Decrease copies"
                disabled={printOptions.copies <= PRICING_LIMITS.MIN_COPIES}
                onClick={() => updateCopies(printOptions.copies - 1)}
                className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F172A] hover:bg-slate-100 disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>

              <input
                id="copies-input"
                type="number"
                inputMode="numeric"
                min={PRICING_LIMITS.MIN_COPIES}
                max={PRICING_LIMITS.MAX_COPIES}
                value={printOptions.copies}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    updateCopies(parsed);
                  }
                }}
                className="w-20 text-center text-lg font-bold text-[#0F172A] tabular-nums focus:outline-none"
              />

              <button
                type="button"
                aria-label="Increase copies"
                disabled={printOptions.copies >= PRICING_LIMITS.MAX_COPIES}
                onClick={() => updateCopies(printOptions.copies + 1)}
                className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F172A] hover:bg-slate-100 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[#0F172A]">
              Print Mode
            </legend>
            <div
              role="radiogroup"
              aria-label="Print Mode"
              className="grid grid-cols-2 gap-2.5"
            >
              <OptionSelectorCard
                selected={!printOptions.duplex}
                title="Single-sided"
                subtitle="1 page per sheet"
                icon={<FileText className="h-4 w-4 text-slate-600" />}
                onClick={() => setPrintOptions({ duplex: false })}
              />
              <OptionSelectorCard
                selected={printOptions.duplex}
                disabled={!shop.services.duplex}
                title="Double-sided"
                subtitle={
                  shop.services.duplex ? "Front & back" : "Not supported"
                }
                icon={<Layers className="h-4 w-4 text-[#155EEF]" />}
                onClick={() => setPrintOptions({ duplex: true })}
              />
            </div>
          </fieldset>
        </Card>

        <Card padding="sm" className="bg-[#EFF4FF]/60 border-blue-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-700">
            <span>
              {backendEnabled ? "Server calculation" : "Estimated calculation"}
            </span>
            <span className="font-semibold tabular-nums">
              {selectedDocument.pageCount} pages × {printOptions.copies}{" "}
              {printOptions.copies === 1 ? "copy" : "copies"} ×{" "}
              {formatCurrency(displayUnitPrice)} = {formatCurrency(displayTotal)}
            </span>
          </div>
          {printOptions.duplex ? (
            <p className="text-[11px] text-slate-600">
              {localEstimate.billingNote}
            </p>
          ) : null}
        </Card>
      </div>
    </PageShell>
  );
}
