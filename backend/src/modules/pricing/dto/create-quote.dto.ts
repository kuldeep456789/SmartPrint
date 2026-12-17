import { ApiProperty } from "@nestjs/swagger";
import { ColorMode, PaperSize } from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  ValidateNested,
} from "class-validator";

export class PrintOptionsDto {
  @ApiProperty({ enum: PaperSize, example: PaperSize.A4 })
  @IsEnum(PaperSize)
  paperSize!: PaperSize;

  @ApiProperty({ enum: ColorMode, example: ColorMode.BW })
  @IsEnum(ColorMode)
  colorMode!: ColorMode;

  @ApiProperty({ example: 2, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  copies!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  duplex!: boolean;
}

export class CreateQuoteDto {
  @ApiProperty({ example: "upl_123" })
  @IsString()
  @IsNotEmpty()
  uploadId!: string;

  @ApiProperty({ type: PrintOptionsDto })
  @ValidateNested()
  @Type(() => PrintOptionsDto)
  options!: PrintOptionsDto;
}
