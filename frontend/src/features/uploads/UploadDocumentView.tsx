"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { PdfDropzone } from "@/components/upload/PdfDropzone";
import { PdfPreviewGrid } from "@/components/upload/PdfPreviewGrid";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { apiClient, isBackendApiEnabled } from "@/lib/api-client";
import { formatFileSize } from "@/lib/utils";
import { getMaxPdfSizeMb } from "@/lib/validation";
import {
  documentService,
  type RenderedPdfPage,
} from "@/services/document.service";
import { getShopBySlug } from "@/services/shop.service";
import { useCustomerStore } from "@/stores/customer-store";

const INITIAL_PREVIEW_BATCH = 6;

export function UploadDocumentView() {
  const router = useRouter();
  const shopSlug = useCustomerStore((s) => s.shopSlug);
  const activeShop = useCustomerStore((s) => s.activeShop);
  const sessionToken = useCustomerStore((s) => s.sessionToken);
  const selectedDocument = useCustomerStore((s) => s.document);
  const setSessionToken = useCustomerStore((s) => s.setSessionToken);
  const setUploadId = useCustomerStore((s) => s.setUploadId);
  const setDocument = useCustomerStore((s) => s.setDocument);
  const clearDocument = useCustomerStore((s) => s.clearDocument);

  const shop = activeShop ?? (shopSlug ? getShopBySlug(shopSlug) : null);
  const maxSizeMb = getMaxPdfSizeMb();
  const backendEnabled = isBackendApiEnabled();

  const [isParsing, setIsParsing] = useState(false);
  const [statusNote, setStatusNote] = useState<string>(
    "Verifying file structure and counting printable pages"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [renderedPages, setRenderedPages] = useState<RenderedPdfPage[]>([]);
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [showReplaceDropzone, setShowReplaceDropzone] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const renderRange = async (
    file: File,
    fromPage: number,
    toPage: number,
    append: boolean
  ) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRenderingPreview(true);
    try {
      const pageNumbers: number[] = [];
      for (let p = fromPage; p <= toPage; p += 1) {
        pageNumbers.push(p);
      }
      const batch = await documentService.renderPageThumbnails(
        file,
        pageNumbers,
        280,
        controller.signal
      );
      if (!controller.signal.aborted) {
        setRenderedPages((prev) => (append ? [...prev, ...batch] : batch));
      }
    } catch {
      // Non-fatal: page count already succeeded
    } finally {
      if (!controller.signal.aborted) {
        setIsRenderingPreview(false);
      }
    }
  };

  useEffect(() => {
    if (selectedDocument.file && selectedDocument.pageCount > 0) {
      const initialCount = Math.min(
        selectedDocument.pageCount,
        INITIAL_PREVIEW_BATCH
      );
      renderRange(selectedDocument.file, 1, initialCount, false);
    } else {
      setRenderedPages([]);
    }

    return () => {
      abortControllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDocument.file]);

  const handleFileSelected = async (file: File) => {
    if (!shop) return;
    abortControllerRef.current?.abort();
    setErrorMessage(null);
    setIsParsing(true);
    setRenderedPages([]);
    setStatusNote("Verifying file structure and counting printable pages");

    const localResult = await documentService.validateAndParsePdf(file);
    if (!localResult.valid || !localResult.pageCount) {
      setIsParsing(false);
      setErrorMessage(
        localResult.errorMessage ?? "Unable to validate the selected PDF."
      );
      return;
    }

    let authoritativePageCount = localResult.pageCount;

    if (backendEnabled) {
      try {
        let activeSession = sessionToken;
        if (!activeSession) {
          setStatusNote("Starting secure customer session...");
          const session = await apiClient.createCustomerSession(shop.slug);
          activeSession = session.sessionToken;
          setSessionToken(activeSession);
        }

        setStatusNote("Requesting private signed upload URL...");
        const intent = await apiClient.createUploadIntent(activeSession, file);

        setStatusNote("Uploading PDF securely to private storage...");
        await apiClient.uploadPdfToSignedUrl(intent.uploadUrl, file);

        setStatusNote("Validating PDF and counting pages on backend...");
        const validated = await apiClient.completeUpload(
          activeSession,
          intent.uploadId
        );

        authoritativePageCount = validated.pageCount;
        setUploadId(validated.uploadId);
      } catch (err: unknown) {
        setIsParsing(false);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Backend upload validation failed."
        );
        return;
      }
    }

    setIsParsing(false);
    setShowReplaceDropzone(false);
    setDocument({
      file,
      fileName: file.name,
      pageCount: authoritativePageCount,
      fileSize: file.size,
      mimeType: file.type || "application/pdf",
      parsedAt: new Date().toISOString(),
    });
  };

  const handleRemove = () => {
    abortControllerRef.current?.abort();
    setRenderedPages([]);
    setErrorMessage(null);
    setShowReplaceDropzone(false);
    clearDocument();
  };

  const handleLoadMorePreviews = () => {
    if (!selectedDocument.file) return;
    const nextFrom = renderedPages.length + 1;
    const nextTo = Math.min(
      selectedDocument.pageCount,
      nextFrom + INITIAL_PREVIEW_BATCH - 1
    );
    if (nextFrom <= nextTo) {
      renderRange(selectedDocument.file, nextFrom, nextTo, true);
    }
  };

  if (!shop) {
    return (
      <PageShell title="Upload Document" backHref="/">
        <Card className="mt-4 text-center space-y-4" padding="lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF4FF] text-[#155EEF]">
            <Store className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0F172A]">
              No print shop selected
            </h2>
            <p className="text-sm text-slate-600">
              Scan a shop QR code first so we can apply that shop&apos;s print
              capabilities and pricing.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/s/rahul-xerox">
              <Button variant="primary" fullWidth>
                Open Rahul Xerox &amp; Printing
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline" fullWidth>
                Demo Directory
              </Button>
            </Link>
          </div>
        </Card>
      </PageShell>
    );
  }

  const hasValidFile = Boolean(
    selectedDocument.file && selectedDocument.pageCount > 0
  );

  return (
    <PageShell
      title="Upload Document"
      backHref={`/s/${shop.slug}`}
      backLabel="Back to shop page"
      stickyFooter={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!hasValidFile || isParsing}
          onClick={() => router.push("/print-options")}
        >
          Continue
          <ArrowRight className="h-4 w-4" />
        </Button>
      }
    >
      <FlowStepper currentStep={2} />

      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
          <span className="text-slate-500">Printing at</span>
          <span className="font-semibold text-[#0F172A]">{shop.name}</span>
        </div>

        {errorMessage ? (
          <Alert
            tone="danger"
            title="PDF Validation Error"
            icon={<AlertCircle className="h-4 w-4 text-red-600" />}
          >
            {errorMessage}
          </Alert>
        ) : null}

        {isParsing ? (
          <Card className="py-10 text-center space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#155EEF]" />
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                {backendEnabled ? "Uploading & Validating PDF..." : "Inspecting PDF locally..."}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{statusNote}</p>
            </div>
          </Card>
        ) : null}

        {!isParsing && (!hasValidFile || showReplaceDropzone) ? (
          <PdfDropzone
            maxSizeMb={maxSizeMb}
            hasExistingFile={hasValidFile}
            onFileSelected={handleFileSelected}
          />
        ) : null}

        {!isParsing && hasValidFile ? (
          <>
            <Card padding="sm" className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 border border-red-100">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">
                    {selectedDocument.fileName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedDocument.pageCount}{" "}
                    {selectedDocument.pageCount === 1 ? "page" : "pages"} •{" "}
                    {formatFileSize(selectedDocument.fileSize)}
                  </p>
                </div>
                <CheckCircle2
                  aria-label="PDF validated"
                  className="h-5 w-5 shrink-0 text-emerald-600"
                />
              </div>

              <div className="flex gap-2 border-t border-slate-100 pt-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setShowReplaceDropzone((v) => !v)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {showReplaceDropzone ? "Cancel Replace" : "Replace PDF"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={handleRemove}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              </div>
            </Card>

            <PdfPreviewGrid
              pages={renderedPages}
              totalPages={selectedDocument.pageCount}
              isRendering={isRenderingPreview}
              onLoadMore={handleLoadMorePreviews}
            />
          </>
        ) : null}

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#155EEF]" />
          <span>
            {backendEnabled
              ? "Private temporary upload: your PDF is uploaded via short-lived signed URL and validated server-side."
              : "Phase 1 privacy guarantee: Your PDF stays in local browser memory and is never uploaded to any server."}
          </span>
        </div>
      </div>
    </PageShell>
  );
}
