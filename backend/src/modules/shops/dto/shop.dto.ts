import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ColorMode, PaperSize, ShopStatus } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class CreateShopkeeperShopDto {
  @ApiProperty({ example: "Rahul Xerox & Printing" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: "rahul-xerox-main" })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "slug must be lowercase alphanumeric with hyphens only",
  })
  slug!: string;

  @ApiProperty({ example: "Main Market" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  addressLine!: string;

  @ApiProperty({ example: "Ranchi" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city!: string;

  @ApiProperty({ example: "Jharkhand" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  state!: string;

  @ApiPropertyOptional({ example: "+91 98765 43210" })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  contactPhone?: string;

  @ApiPropertyOptional({ example: "Counter #1 — Main Desk" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  counterCodeHint?: string;
}

export class UpdateShopkeeperShopDto {
  @ApiPropertyOptional({ example: "Rahul Xerox & Printing" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: "rahul-xerox-main" })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "slug must be lowercase alphanumeric with hyphens only",
  })
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  addressLine?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  counterCodeHint?: string;
}

export class UpdateShopStatusDto {
  @ApiProperty({ enum: ShopStatus, example: ShopStatus.ACTIVE })
  @IsEnum(ShopStatus)
  status!: ShopStatus;
}

export class ShopPricingRateItemDto {
  @ApiProperty({ enum: PaperSize, example: PaperSize.A4 })
  @IsEnum(PaperSize)
  paperSize!: PaperSize;

  @ApiProperty({ enum: ColorMode, example: ColorMode.BW })
  @IsEnum(ColorMode)
  colorMode!: ColorMode;

  @ApiProperty({ example: 200, description: "Integer minor currency units (paise)" })
  @IsInt()
  @Min(0)
  @Max(100000)
  pricePerPagePaise!: number;
}

export class UpdateShopPricingDto {
  @ApiProperty({ example: 100, minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  maxCopies!: number;

  @ApiProperty({ type: [ShopPricingRateItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ShopPricingRateItemDto)
  rates!: ShopPricingRateItemDto[];
}

export class PrinterCapabilitiesInputDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  bw!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  color!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  duplex!: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  scan?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  xerox?: boolean;

  @ApiProperty({ enum: PaperSize, isArray: true, example: ["A4", "A3"] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(PaperSize, { each: true })
  paperSizes!: PaperSize[];
}

export class UpsertPrinterDto {
  @ApiProperty({ example: "Canon Main Desk Printer" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: "Canon imageRUNNER 2625i" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  modelName?: string;

  @ApiProperty({ type: PrinterCapabilitiesInputDto })
  @ValidateNested()
  @Type(() => PrinterCapabilitiesInputDto)
  capabilities!: PrinterCapabilitiesInputDto;
}
