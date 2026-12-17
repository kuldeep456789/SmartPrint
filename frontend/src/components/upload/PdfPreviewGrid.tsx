"use client";

import React, { useState } from "react";
import { Loader2, Maximize2, X } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";
import type { RenderedPdfPage } from "@/services/document.service";

interface PdfPreviewGridProps {
  pages: RenderedPdfPage[];
  totalPages: number;
  isRendering: boolean;
  onLoadMore: () => void;
}

export function PdfPreviewGrid({
  pages,
  totalPages,
  isRendering,
  onLoadMore,
}: PdfPreviewGridProps) {
  const [zoomedPage, setZoomedPage] = useState<RenderedPdfPage | null>(null);
  const hasMore = pages.length < totalPages;

  return (
    <Card padding="md" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Document Preview
          </h2>
          <p className="text-xs text-slate-500">
            Showing {pages.length} of {totalPages}{" "}
            {totalPages === 1 ? "page" : "pages"}
          </p>
        </div>
        {isRendering ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#155EEF]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Rendering...
          </span>
        ) : null}
      </div>

      {pages.length === 0 && isRendering ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="aspect-[3/4] animate-pulse rounded-xl border border-slate-200 bg-slate-100"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {pages.map((page) => (
            <button
              key={page.pageNumber}
              type="button"
              onClick={() => setZoomedPage(page)}
              className="group relative flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-1.5 hover:border-[#155EEF] transition-colors focus-visible:ring-2"
              aria-label={`Preview page ${page.pageNumber}`}
            >
              <div className="relative w-full overflow-hidden rounded-lg bg-white border border-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={page.dataUrl}
                  alt={`Page ${page.pageNumber} preview`}
                  className="w-full h-auto object-contain"
                />
                <span className="absolute right-1 top-1 rounded-md bg-slate-900/65 p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="h-3 w-3" />
                </span>
              </div>
              <span className="mt-1 text-xs font-medium text-slate-600">
                {page.pageNumber}
              </span>
            </button>
          ))}
        </div>
      )}

      {hasMore ? (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            fullWidth
            disabled={isRendering}
            onClick={onLoadMore}
          >
            {isRendering
              ? "Loading pages..."
              : `Load More Pages (${totalPages - pages.length} remaining)`}
          </Button>
        </div>
      ) : null}

      {/* Page Zoom Modal */}
      {zoomedPage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Page ${zoomedPage.pageNumber} enlarged preview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setZoomedPage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-lg w-full overflow-auto rounded-2xl bg-white p-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-sm font-semibold text-[#0F172A]">
                Page {zoomedPage.pageNumber} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Close enlarged preview"
                onClick={() => setZoomedPage(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedPage.dataUrl}
              alt={`Enlarged page ${zoomedPage.pageNumber}`}
              className="w-full h-auto rounded-lg border border-slate-200"
            />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
