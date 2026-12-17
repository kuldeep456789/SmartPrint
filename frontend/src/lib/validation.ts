import { z } from "zod";
import { PRICING_LIMITS } from "@/mocks/pricing";
import type { DocumentValidationResult } from "@/types/document";
import type { Shop } from "@/types/shop";

const DEFAULT_MAX_PDF_SIZE_MB = 50;

export function getMaxPdfSizeBytes(): number {
  const raw = process.env.NEXT_PUBLIC_MAX_PDF_SIZE_MB;
  const parsed = raw ? Number(raw) : DEFAULT_MAX_PDF_SIZE_MB;
  const validMb =
    Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_PDF_SIZE_MB;
  return validMb * 1024 * 1024;
}

export function getMaxPdfSizeMb(): number {
  return Math.round(getMaxPdfSizeBytes() / (1024 * 1024));
}

export const printOptionsSchema = z.object({
  colorMode: z.enum(["BW", "COLOR"]),
  paperSize: z.enum(["A4", "A3"]),
  copies: z
    .number()
    .int("Copies must be a whole number")
    .min(PRICING_LIMITS.MIN_COPIES, `Minimum ${PRICING_LIMITS.MIN_COPIES} copy`)
    .max(
      PRICING_LIMITS.MAX_COPIES,
      `Maximum ${PRICING_LIMITS.MAX_COPIES} copies per order`
    ),
  duplex: z.boolean(),
});

export const paymentMethodSchema = z.enum(["ONLINE", "COUNTER"]);

export function validatePrintOptionsAgainstShop(
  options: z.infer<typeof printOptionsSchema>,
  shop: Shop
): { valid: boolean; error?: string } {
  const parsed = printOptionsSchema.safeParse(options);
  if (!parsed.success) {
    return {
      valid: false,
      error: parsed.error.issues[0]?.message ?? "Invalid print settings.",
    };
  }

  if (options.colorMode === "COLOR" && !shop.services.color) {
    return { valid: false, error: "Color printing is not available at this shop." };
  }
  if (options.colorMode === "BW" && !shop.services.bw) {
    return {
      valid: false,
      error: "Black & white printing is not available at this shop.",
    };
  }
  if (!shop.services.paperSizes.includes(options.paperSize)) {
    return {
      valid: false,
      error: `${options.paperSize} paper size is not supported by this shop.`,
    };
  }
  if (options.duplex && !shop.services.duplex) {
    return {
      valid: false,
      error: "Double-sided (duplex) printing is not supported by this shop.",
    };
  }

  return { valid: true };
}

export function validatePdfFileMetadata(file: File): DocumentValidationResult {
  const maxBytes = getMaxPdfSizeBytes();
  const maxMb = getMaxPdfSizeMb();
  const fileName = file.name.toLowerCase();

  if (!fileName.endsWith(".pdf")) {
    return {
      valid: false,
      errorCode: "INVALID_EXTENSION",
      errorMessage: "Only PDF files (.pdf) are supported in V1.",
    };
  }

  // Some browsers/OS combinations provide an empty MIME type for valid local files;
  // reject explicitly wrong non-empty MIME types and verify magic bytes next.
  if (file.type && file.type !== "application/pdf") {
    return {
      valid: false,
      errorCode: "INVALID_MIME_TYPE",
      errorMessage: `Invalid file type (${file.type}). Please select a valid PDF document.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      errorCode: "EMPTY_FILE",
      errorMessage: "The selected PDF file is empty (0 bytes).",
    };
  }

  if (file.size > maxBytes) {
    return {
      valid: false,
      errorCode: "FILE_TOO_LARGE",
      errorMessage: `File exceeds the ${maxMb} MB maximum limit. Please choose a smaller PDF.`,
    };
  }

  return { valid: true };
}

export function hasPdfMagicHeader(buffer: ArrayBuffer): boolean {
  const slice = new Uint8Array(buffer.slice(0, 1024));
  const text = new TextDecoder("ascii", { fatal: false }).decode(slice);
  return text.includes("%PDF-");
}
