import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PaperSize } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";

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
