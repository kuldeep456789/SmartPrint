import { ApiProperty } from "@nestjs/swagger";
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  Min,
} from "class-validator";

export class CreateUploadIntentDto {
  @ApiProperty({ example: "Notes.pdf" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  @Matches(/\.pdf$/i, { message: "Only PDF (.pdf) files are accepted in V1" })
  fileName!: string;

  @ApiProperty({ example: 1843200 })
  @IsInt()
  @Min(1)
  fileSizeBytes!: number;

  @ApiProperty({ example: "application/pdf" })
  @IsString()
  @Matches(/^application\/pdf$/i, {
    message: "mimeType must be application/pdf",
  })
  mimeType!: string;
}
