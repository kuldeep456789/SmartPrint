import { hasPdfMagicHeader, validatePdfFileMetadata } from "@/lib/validation";
import type { DocumentValidationResult } from "@/types/document";

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

let workerConfigured = false;

async function getPdfJs() {
  if (typeof window === "undefined") {
    throw new Error("PDF parsing is only supported in the browser.");
  }
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    workerConfigured = true;
  }
  return pdfjs;
}

export const documentService = {
  async validateAndParsePdf(file: File): Promise<DocumentValidationResult> {
    const metaCheck = validatePdfFileMetadata(file);
    if (!metaCheck.valid) {
      return metaCheck;
    }

    try {
      const buffer = await file.arrayBuffer();
      if (!hasPdfMagicHeader(buffer)) {
        return {
          valid: false,
          errorCode: "INVALID_PDF_HEADER",
          errorMessage:
            "This file does not appear to be a valid PDF document (missing PDF header).",
        };
      }

      const pdfjs = await getPdfJs();
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
      });

      const pdfDoc = await loadingTask.promise;
      const pageCount = pdfDoc.numPages;
      await pdfDoc.destroy();

      if (!pageCount || pageCount < 1) {
        return {
          valid: false,
          errorCode: "NO_PAGES",
          errorMessage: "The PDF contains 0 printable pages.",
        };
      }

      return {
        valid: true,
        pageCount,
      };
    } catch (error: unknown) {
      const err = error as { name?: string; message?: string };
      if (
        err?.name === "PasswordException" ||
        err?.message?.toLowerCase().includes("password")
      ) {
        return {
          valid: false,
          errorCode: "PASSWORD_PROTECTED",
          errorMessage:
            "Password-protected PDFs cannot be printed automatically. Please remove the password and try again.",
        };
      }

      return {
        valid: false,
        errorCode: "CORRUPT_OR_UNREADABLE",
        errorMessage:
          "Could not parse this PDF. The file may be corrupted or unsupported.",
      };
    }
  },

  async renderPageThumbnails(
    file: File,
    pageNumbers: number[],
    targetWidth = 240,
    signal?: AbortSignal
  ): Promise<RenderedPdfPage[]> {
    if (pageNumbers.length === 0) return [];

    const buffer = await file.arrayBuffer();
    if (signal?.aborted) return [];

    const pdfjs = await getPdfJs();
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
    });

    const pdfDoc = await loadingTask.promise;
    const rendered: RenderedPdfPage[] = [];

    try {
      for (const pageNum of pageNumbers) {
        if (signal?.aborted) break;
        if (pageNum < 1 || pageNum > pdfDoc.numPages) continue;

        const page = await pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) continue;

        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        context.scale(pixelRatio, pixelRatio);

        // Fill white background for transparent PDFs
        context.fillStyle = "#FFFFFF";
        context.fillRect(0, 0, viewport.width, viewport.height);

        await page.render({
          canvasContext: context,
          viewport,
        }).promise;

        if (!signal?.aborted) {
          rendered.push({
            pageNumber: pageNum,
            dataUrl: canvas.toDataURL("image/png"),
            width: Math.round(viewport.width),
            height: Math.round(viewport.height),
          });
        }

        page.cleanup();
      }
    } finally {
      await pdfDoc.destroy();
    }

    return rendered;
  },
};
