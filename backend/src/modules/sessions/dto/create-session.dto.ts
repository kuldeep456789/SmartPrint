import { ApiProperty } from "@nestjs/swagger";
import { IsString, Matches, MaxLength, MinLength } from "class-validator";

export class CreateSessionDto {
  @ApiProperty({ example: "rahul-xerox" })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/^[a-z0-9-]+$/i, {
    message: "shopSlug may only contain letters, digits, and hyphens",
  })
  shopSlug!: string;
}
