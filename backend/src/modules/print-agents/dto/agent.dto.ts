import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PrinterStatus } from "@prisma/client";
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export class EnrollPrintAgentDto {
  @ApiProperty({ example: "SP-ABCD-1234" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pairingCode!: string;

  @ApiProperty({ example: "1.0.0" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  agentVersion!: string;

  @ApiPropertyOptional({ example: "Windows 11 Pro 23H2" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  osInfo?: string;

  @ApiPropertyOptional({ example: "Canon imageRUNNER 2625i USB" })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  selectedPrinterQueue?: string;
}

export class AgentHeartbeatDto {
  @ApiProperty({ enum: PrinterStatus, example: PrinterStatus.ONLINE })
  @IsEnum(PrinterStatus)
  printerStatus!: PrinterStatus;

  @ApiPropertyOptional({ example: "1.0.0" })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  agentVersion?: string;

  @ApiPropertyOptional({ example: "Windows 11 Pro 23H2" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  osInfo?: string;

  @ApiPropertyOptional({ example: "Canon imageRUNNER 2625i USB" })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  selectedPrinterQueue?: string;

  @ApiPropertyOptional({ example: "PRINTER_UNAVAILABLE" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  lastErrorCode?: string;
}

export class AgentJobAttemptDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  attemptId!: string;
}

export class AgentJobProgressDto extends AgentJobAttemptDto {
  @ApiProperty({ enum: ["DOWNLOADING", "SENT_TO_PRINTER"] })
  @IsIn(["DOWNLOADING", "SENT_TO_PRINTER"])
  stage!: "DOWNLOADING" | "SENT_TO_PRINTER";

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class AgentJobSucceededDto extends AgentJobAttemptDto {
  @ApiPropertyOptional({ example: "42" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  spoolerJobId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class AgentJobFailedDto extends AgentJobAttemptDto {
  @ApiProperty({
    example: "PRINTER_UNAVAILABLE",
    description:
      "Classified error code (PRINTER_UNAVAILABLE, UNSUPPORTED_SETTING, INVALID_PDF, DOWNLOAD_AUTH_FAILURE, UNKNOWN_DRIVER_ERROR)",
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  errorCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  errorMessage?: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  retryable!: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  spoolerSubmitted?: boolean;
}
