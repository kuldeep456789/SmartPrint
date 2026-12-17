import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, QuoteStatus, UploadStatus } from "@prisma/client";
import type { AuthenticatedCustomerSession } from "@/common/decorators/current-session.decorator";
import { PrismaService } from "@/database/prisma.service";
import { ShopsService } from "@/modules/shops/shops.service";
import type { CreateQuoteDto } from "./dto/create-quote.dto";

@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly shopsService: ShopsService
  ) {}

  async createQuote(
    session: AuthenticatedCustomerSession,
    dto: CreateQuoteDto
  ) {
    const upload = await this.prisma.documentUpload.findUnique({
      where: { id: dto.uploadId },
    });

    if (!upload) {
      throw new NotFoundException({
        code: "UPLOAD_NOT_FOUND",
        message: "Upload not found.",
      });
    }

    if (upload.sessionId !== session.id || upload.shopId !== session.shopId) {
      throw new ForbiddenException({
        code: "UPLOAD_FORBIDDEN",
        message: "Upload does not belong to this customer session.",
      });
    }

    if (upload.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException({
        code: "UPLOAD_EXPIRED",
        message: "Upload has expired. Please re-upload your PDF.",
      });
    }

    if (upload.status !== UploadStatus.VALIDATED || !upload.pageCount) {
      throw new ConflictException({
        code: "UPLOAD_NOT_READY",
        message: "Upload must be finalized and validated before quoting.",
      });
    }

    const { shop, capabilities } = await this.shopsService.assertShopActiveById(
      session.shopId
    );

    const { options } = dto;
    const maxCopies = (shop as { maxCopies?: number }).maxCopies ?? 100;
    if (options.copies > maxCopies) {
      throw new UnprocessableEntityException({
        code: "COPIES_LIMIT_EXCEEDED",
        message: `This shop allows at most ${maxCopies} copies per print order.`,
      });
    }
    if (options.colorMode === "BW" && !capabilities.bw) {
      throw new UnprocessableEntityException({
        code: "INVALID_OPTIONS",
        message: "Black & white printing is not supported by this shop.",
      });
    }
    if (options.colorMode === "COLOR" && !capabilities.color) {
      throw new UnprocessableEntityException({
        code: "INVALID_OPTIONS",
        message: "Color printing is not supported by this shop.",
      });
    }
    if (!capabilities.paperSizes.includes(options.paperSize)) {
      throw new UnprocessableEntityException({
        code: "INVALID_OPTIONS",
        message: `${options.paperSize} paper size is not supported by this shop.`,
      });
    }
    if (options.duplex && !capabilities.duplex) {
      throw new UnprocessableEntityException({
        code: "INVALID_OPTIONS",
        message: "Double-sided (duplex) printing is not supported by this shop.",
      });
    }

    const rate = shop.pricing.find(
      (p) =>
        p.active &&
        p.paperSize === options.paperSize &&
        p.colorMode === options.colorMode
    );

    if (!rate || rate.pricePerPagePaise <= 0) {
      throw new UnprocessableEntityException({
        code: "INVALID_OPTIONS",
        message: "No active price configured for the selected print options.",
      });
    }

    // Integer-paise page-based calculation: total = pageCount * copies * unitPricePaise
    const pageCount = upload.pageCount;
    const copies = options.copies;
    const unitPricePaise = rate.pricePerPagePaise;
    const totalAmountPaise = pageCount * copies * unitPricePaise;

    const quoteTtlMinutes =
      this.configService.get<number>("quoteTtlMinutes") ?? 15;
    const expiresAt = new Date(Date.now() + quoteTtlMinutes * 60 * 1000);

    const quote = await this.prisma.printQuote.create({
      data: {
        uploadId: upload.id,
        shopId: shop.id,
        optionsJson: options as unknown as Prisma.InputJsonValue,
        pricingVersion: rate.version,
        unitPricePaise,
        pageCount,
        copies,
        amountPaise: totalAmountPaise,
        currency: "INR",
        status: QuoteStatus.VALID,
        expiresAt,
      },
    });

    return {
      quoteId: quote.id,
      uploadId: quote.uploadId,
      shopId: quote.shopId,
      pageCount: quote.pageCount,
      copies: quote.copies,
      unitPricePaise: quote.unitPricePaise,
      totalAmountPaise: quote.amountPaise,
      currency: quote.currency,
      pricingVersion: quote.pricingVersion,
      options,
      billingRule: "PER_DOCUMENT_PAGE",
      expiresAt: quote.expiresAt.toISOString(),
    };
  }
}
