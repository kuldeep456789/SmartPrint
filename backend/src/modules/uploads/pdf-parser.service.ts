import { Injectable, UnprocessableEntityException } from "@nestjs/common";

export interface PdfParseResult {
  pageCount: number;
}

const nativeImport = new Function(
  "specifier",
  "return import(specifier)"
) as (specifier: string) => Promise<unknown>;

@Injectable()
export class PdfParserService {
  hasPdfHeader(buffer: Buffer): boolean {
    if (buffer.length < 5) return false;
    const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("ascii");
    return head.includes("%PDF-");
  }

  async extractPageCount(buffer: Buffer): Promise<PdfParseResult> {
    if (!this.hasPdfHeader(buffer)) {
      throw new UnprocessableEntityException({
        code: "INVALID_PDF_HEADER",
        message: "File does not contain a valid %PDF- header.",
      });
    }

    const pdfjs = (await nativeImport(
      "pdfjs-dist/legacy/build/pdf.mjs"
    )) as {
      getDocument: (src: Record<string, unknown>) => {
        promise: Promise<{ numPages: number; destroy: () => Promise<void> }>;
      };
    };

    let doc: { numPages: number; destroy: () => Promise<void> } | null = null;
    try {
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true,
        disableFontFace: true,
        isEvalSupported: false,
        verbosity: 0,
      });

      doc = await loadingTask.promise;
      const pageCount = doc.numPages;

      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw new UnprocessableEntityException({
          code: "EMPTY_PDF_PAGES",
          message: "PDF contains zero printable pages.",
        });
      }

      return { pageCount };
    } catch (error: unknown) {
      if (error instanceof UnprocessableEntityException) {
        throw error;
      }

      const err = error as { name?: string; message?: string };
      if (
        err?.name === "PasswordException" ||
        err?.message?.toLowerCase().includes("password")
      ) {
        throw new UnprocessableEntityException({
          code: "PASSWORD_PROTECTED_PDF",
          message:
            "Password-protected PDFs are not supported. Please remove the password and re-upload.",
        });
      }

      throw new UnprocessableEntityException({
        code: "INVALID_PDF",
        message: "PDF could not be parsed. File may be corrupted or unsupported.",
      });
    } finally {
      if (doc) {
        await doc.destroy().catch(() => undefined);
      }
    }
  }
}
