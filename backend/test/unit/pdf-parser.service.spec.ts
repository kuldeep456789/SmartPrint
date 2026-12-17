import { UnprocessableEntityException } from "@nestjs/common";
import { PDFDocument } from "pdf-lib";
import { PdfParserService } from "../../src/modules/uploads/pdf-parser.service";

describe("PdfParserService", () => {
  const parser = new PdfParserService();

  it("extracts exact page count from a valid multi-page PDF", async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage();
    pdfDoc.addPage();
    pdfDoc.addPage();
    const bytes = Buffer.from(await pdfDoc.save());

    const result = await parser.extractPageCount(bytes);
    expect(result.pageCount).toBe(3);
  });

  it("rejects non-PDF files missing %PDF- header", async () => {
    const invalid = Buffer.from("<html><body>Not a PDF</body></html>", "utf8");
    await expect(parser.extractPageCount(invalid)).rejects.toThrow(
      UnprocessableEntityException
    );
  });

  it("rejects corrupted PDF bytes cleanly", async () => {
    const corrupt = Buffer.from("%PDF-1.7\n%corrupt-stream-data", "utf8");
    await expect(parser.extractPageCount(corrupt)).rejects.toThrow(
      UnprocessableEntityException
    );
  });
});
