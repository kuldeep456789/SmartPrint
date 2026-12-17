import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentSession,
  type AuthenticatedCustomerSession,
} from "@/common/decorators/current-session.decorator";
import { CustomerSessionGuard } from "@/common/guards/customer-session.guard";
import { CreateUploadIntentDto } from "./dto/create-upload.dto";
import { UploadsService } from "./uploads.service";

@ApiTags("uploads")
@ApiHeader({
  name: "x-customer-session",
  description: "Short-lived anonymous customer session token",
  required: true,
})
@UseGuards(CustomerSessionGuard)
@Controller("uploads")
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post()
  @ApiOperation({
    summary: "Create upload intent and receive short-lived private signed upload URL",
  })
  async createIntent(
    @CurrentSession() session: AuthenticatedCustomerSession,
    @Body() dto: CreateUploadIntentDto
  ) {
    return this.uploadsService.createUploadIntent(session, dto);
  }

  @Post(":id/complete")
  @ApiOperation({
    summary:
      "Finalize upload, validate PDF bytes privately, and extract authoritative page count",
  })
  async completeUpload(
    @CurrentSession() session: AuthenticatedCustomerSession,
    @Param("id") uploadId: string
  ) {
    return this.uploadsService.finalizeUpload(session, uploadId);
  }

  @Get(":id")
  @ApiOperation({ summary: "Fetch upload validation result for owning session" })
  async getUpload(
    @CurrentSession() session: AuthenticatedCustomerSession,
    @Param("id") uploadId: string
  ) {
    return this.uploadsService.getUploadForSession(session, uploadId);
  }
}
